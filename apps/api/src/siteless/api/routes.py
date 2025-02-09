"""Plans, runs, leads, exports, lead triage and health."""

from importlib.metadata import version
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BeforeValidator, Field

from siteless import service
from siteless.api.deps import ConnDep, SettingsDep
from siteless.api.schemas import (
    BulkPlaceUpdate,
    DemoSearch,
    Health,
    Keys,
    Limits,
    PlaceUpdate,
    PlanRequest,
    RunOut,
    RunRequest,
)
from siteless.db import leads as lead_store
from siteless.db import queue
from siteless.db.leads import LeadRow, LeadSort, PlaceChanges, PlaceRow, RunSummary
from siteless.db.plans import StoredPlan
from siteless.db.pool import Conn
from siteless.db.queue import Run
from siteless.exporters import EXPORTS, ExportFormat
from siteless.models import Presence
from siteless.planner import PlanningError, recorded_searches


def _split_commas(value: object) -> object:
    """Accept ids=1&ids=2 and ids=1,2 alike; an empty selection is an error, not "everything"."""
    if isinstance(value, list):
        ids = [part for item in value for part in str(item).split(",") if part.strip()]
        if not ids:
            raise ValueError("ids is empty; leave it out to export every lead")
        return ids
    return value


PlaceId = Annotated[int, Field(ge=1, le=2**63 - 1)]
SelectedIds = Annotated[
    list[PlaceId] | None,
    Query(description="Only these place ids; repeat the parameter or separate with commas"),
    BeforeValidator(_split_commas),
]

public = APIRouter(tags=["health"])
router = APIRouter()


@public.get("/health")
async def health(settings: SettingsDep) -> Health:
    return Health(
        mode="demo" if settings.demo_mode else "live",
        keys=Keys(serper=settings.serper_api_key is not None, llm=settings.llm_api_key is not None),
        version=version("siteless"),
        limits=Limits(
            run_max_usd=settings.run_max_usd,
            run_max_queries=settings.run_max_queries,
            serper_rps=settings.serper_rps,
        ),
        demo_searches=[
            DemoSearch(niche=niche, region=region) for niche, region in recorded_searches()
        ]
        if settings.demo_mode
        else [],
    )


@router.post("/plans", status_code=status.HTTP_201_CREATED, tags=["plans"])
async def create_plan(body: PlanRequest, settings: SettingsDep, conn: ConnDep) -> StoredPlan:
    """Plan and price a search. Spends no Serper credits."""
    try:
        return await service.make_plan(conn, settings, body.niche, body.region)
    except PlanningError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc


@router.post("/runs", status_code=status.HTTP_201_CREATED, tags=["runs"])
async def create_run(body: RunRequest, settings: SettingsDep, conn: ConnDep) -> RunOut:
    try:
        run = await service.start_run(conn, settings, body.plan_id)
    except service.NotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{exc} with POST /plans") from exc
    except service.OverBudgetError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return RunOut.model_validate(run.model_dump())


@router.post("/runs/{run_id}/rerun", status_code=status.HTTP_201_CREATED, tags=["runs"])
async def rerun(run_id: UUID, settings: SettingsDep, conn: ConnDep) -> RunOut:
    """Start a new run of the plan this run was started from.

    The server cap (RUN_MAX_USD) applies; there is no per-call max_usd as on the MCP tool.
    """
    try:
        run = await service.rerun(conn, settings, run_id)
    except service.NoStoredPlanError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    except service.NotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc)) from exc
    except service.OverBudgetError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return RunOut.model_validate(run.model_dump())


@router.get("/runs", tags=["runs"])
async def list_runs(conn: ConnDep, limit: Annotated[int, Query(ge=1, le=200)] = 50) -> list[RunOut]:
    runs = await queue.list_runs(conn, limit=limit)
    counts = await lead_store.lead_counts(conn, [run.id for run in runs])
    return [_with_counts(run, counts) for run in runs]


@router.get("/runs/{run_id}", tags=["runs"])
async def get_run(run_id: UUID, conn: ConnDep) -> RunOut:
    return await _run_out(conn, run_id)


@router.post("/runs/{run_id}/cancel", tags=["runs"])
async def cancel_run(run_id: UUID, conn: ConnDep) -> RunOut:
    if not await queue.request_cancel(conn, run_id):
        run = await _run_out(conn, run_id)
        raise HTTPException(status.HTTP_409_CONFLICT, f"The run already ended ({run.status})")
    return await _run_out(conn, run_id)


@router.get("/runs/{run_id}/leads", tags=["leads"])
async def run_leads(
    run_id: UUID,
    conn: ConnDep,
    presence: Presence | None = None,
    min_score: Annotated[int, Query(ge=0, le=100)] = 0,
    new_only: bool = False,
    sort: LeadSort = "-score",
) -> list[LeadRow]:
    await _run_out(conn, run_id)
    return await lead_store.run_leads(
        conn, run_id, presence=presence, min_score=min_score, new_only=new_only, sort=sort
    )


@router.get(
    "/runs/{run_id}/export",
    tags=["leads"],
    response_class=Response,
    responses={200: {"content": {"text/csv": {}, "application/json": {}}}},
)
async def export_run(
    run_id: UUID, conn: ConnDep, format: ExportFormat = "csv", ids: SelectedIds = None
) -> Response:
    await _run_out(conn, run_id)
    render, media_type, extension = EXPORTS[format]
    body = render(await lead_store.run_leads(conn, run_id, ids=ids))
    disposition = f'attachment; filename="siteless-{run_id}.{extension}"'
    return Response(body, media_type=media_type, headers={"Content-Disposition": disposition})


@router.patch("/places", tags=["leads"])
async def update_places(body: BulkPlaceUpdate, conn: ConnDep) -> list[PlaceRow]:
    """Set the status and/or follow-up of many places at once.

    Returns the updated places; unknown ids are ignored. Each change is logged as activity.
    """
    changes = PlaceChanges.model_validate(body.model_dump(exclude_unset=True, exclude={"ids"}))
    return await lead_store.update_places(conn, body.ids, changes)


@router.patch("/places/{place_id}", tags=["leads"])
async def update_place(place_id: PlaceId, body: PlaceUpdate, conn: ConnDep) -> PlaceRow:
    """Change a place's status, note and/or follow-up date; each change is logged as activity."""
    changes = PlaceChanges.model_validate(body.model_dump(exclude_unset=True))
    updated = await lead_store.update_places(conn, [place_id], changes)
    if not updated:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No place {place_id}")
    return updated[0]


async def _run_out(conn: Conn, run_id: UUID) -> RunOut:
    try:
        run = await service.require_run(conn, run_id)
    except service.NotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc)) from exc
    return _with_counts(run, await lead_store.lead_counts(conn, [run_id]))


def _with_counts(run: Run, summaries: dict[UUID, RunSummary]) -> RunOut:
    summary = summaries.get(run.id, RunSummary())
    return RunOut.model_validate({**run.model_dump(), **summary.model_dump()})
