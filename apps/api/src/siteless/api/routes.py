"""Plans, runs, leads, exports, lead triage and health."""

from importlib.metadata import version
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response, status

from siteless.api.deps import ConnDep, SettingsDep
from siteless.api.schemas import Health, Keys, PlaceUpdate, PlanRequest, RunOut, RunRequest
from siteless.cost import SERPER_USD_PER_CREDIT, estimate_cost
from siteless.db import leads as lead_store
from siteless.db import queue
from siteless.db.leads import LeadRow, LeadSort, PlaceRow
from siteless.db.plans import StoredPlan, get_plan, save_plan
from siteless.db.pool import Conn
from siteless.exporters import to_csv, to_hubspot_csv, to_json
from siteless.models import Presence
from siteless.planner import PlanningError, plan_search
from siteless.serper import MAPS_CREDITS_PER_REQUEST

public = APIRouter(tags=["health"])
router = APIRouter()

EXPORTS = {
    "csv": (to_csv, "text/csv; charset=utf-8", "csv"),
    "hubspot": (to_hubspot_csv, "text/csv; charset=utf-8", "hubspot.csv"),
    "json": (to_json, "application/json", "json"),
}


@public.get("/health")
async def health(settings: SettingsDep) -> Health:
    return Health(
        mode="demo" if settings.demo_mode else "live",
        keys=Keys(serper=settings.serper_api_key is not None, llm=settings.llm_api_key is not None),
        version=version("siteless"),
    )


@router.post("/plans", status_code=status.HTTP_201_CREATED, tags=["plans"])
async def create_plan(body: PlanRequest, settings: SettingsDep, conn: ConnDep) -> StoredPlan:
    """Plan and price a search. Spends no Serper credits."""
    try:
        plan = await plan_search(body.niche, body.region, settings=settings)
    except PlanningError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    estimate = estimate_cost(
        plan, credits_per_query=MAPS_CREDITS_PER_REQUEST, usd_per_credit=SERPER_USD_PER_CREDIT
    )
    return await save_plan(conn, plan, estimate)


@router.post("/runs", status_code=status.HTTP_201_CREATED, tags=["runs"])
async def create_run(body: RunRequest, settings: SettingsDep, conn: ConnDep) -> RunOut:
    stored = await get_plan(conn, body.plan_id)
    if stored is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No plan {body.plan_id}; POST /plans first")
    if not settings.demo_mode and stored.estimate.usd > settings.run_max_usd:
        msg = f"The plan is estimated at ${stored.estimate.usd:.2f}, over RUN_MAX_USD"
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, msg)
    run_id = await queue.enqueue_run(
        conn,
        stored.niche,
        stored.region,
        stored.plan.model_dump(),
        stored.estimate.model_dump(),
        plan_id=stored.id,
    )
    return await _run_out(conn, run_id)


@router.get("/runs", tags=["runs"])
async def list_runs(conn: ConnDep, limit: Annotated[int, Query(ge=1, le=200)] = 50) -> list[RunOut]:
    return [
        RunOut.model_validate(run.model_dump()) for run in await queue.list_runs(conn, limit=limit)
    ]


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
    run_id: UUID, conn: ConnDep, format: Literal["csv", "json", "hubspot"] = "csv"
) -> Response:
    await _run_out(conn, run_id)
    render, media_type, extension = EXPORTS[format]
    body = render(await lead_store.run_leads(conn, run_id))
    disposition = f'attachment; filename="siteless-{run_id}.{extension}"'
    return Response(body, media_type=media_type, headers={"Content-Disposition": disposition})


@router.patch("/places/{place_id}", tags=["leads"])
async def update_place(place_id: int, body: PlaceUpdate, conn: ConnDep) -> PlaceRow:
    place = await lead_store.update_place(conn, place_id, status=body.status, note=body.note)
    if place is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No place {place_id}")
    return place


async def _run_out(conn: Conn, run_id: UUID) -> RunOut:
    run = await queue.get_run(conn, run_id)
    if run is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No run {run_id}")
    return RunOut.model_validate(run.model_dump())
