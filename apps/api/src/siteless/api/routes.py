"""Plans, runs, leads, the places explorer, exports, lead triage and health."""

from importlib.metadata import version
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BeforeValidator, Field, ValidationError

from siteless import service
from siteless.api.deps import ConnDep, HttpDep, PoolDep, SettingsDep
from siteless.api.schemas import (
    BulkPlaceUpdate,
    DemoSearch,
    GazetteerStatus,
    Health,
    Keys,
    Limits,
    PlaceUpdate,
    PlanRequest,
    RunOut,
    RunRequest,
    StatusInput,
)
from siteless.db import leads as lead_store
from siteless.db import places as place_store
from siteless.db import queue
from siteless.db.leads import LeadRow, LeadSort, PlaceChanges, PlaceRow, RunSummary
from siteless.db.places import (
    BBox,
    Near,
    PlaceDetail,
    PlaceFilters,
    PlaceSort,
    PlacesPage,
    PresenceFilter,
)
from siteless.db.plans import StoredPlan
from siteless.db.pool import Conn
from siteless.db.queue import Run
from siteless.exporters import EXPORTS, ExportFormat
from siteless.gazetteer.pg import gazetteer_status
from siteless.models import Presence
from siteless.photos import place_photo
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
async def health(settings: SettingsDep, conn: ConnDep) -> Health:
    state, cities = await gazetteer_status(conn)
    return Health(
        mode="demo" if settings.demo_mode else "live",
        planner="demo" if settings.demo_mode else settings.planner_kind,
        place_source=settings.active_place_source,
        keys=Keys(serper=settings.serper_api_key is not None, llm=settings.llm_api_key is not None),
        gazetteer=GazetteerStatus(state=state, cities=cities),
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
    """Plan and price a search of a named region or of an area on the map. Spends no Serper
    credits."""
    try:
        return await service.make_plan(conn, settings, body.niche, body.where)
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


def _numbers(text: str, count: int, name: str, example: str) -> list[float]:
    parts = text.split(",")
    try:
        numbers = [float(part) for part in parts]
    except ValueError:
        numbers = []
    if len(numbers) != count:
        msg = f"{name} must be {count} numbers separated by commas, e.g. {name}={example}"
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, msg)
    return numbers


def _parse[T: (BBox, Near)](model: type[T], values: dict[str, float], name: str) -> T:
    try:
        return model.model_validate(values)
    except ValidationError as exc:
        reasons = "; ".join(str(error["msg"]) for error in exc.errors())
        msg = f"{name} is out of range: {reasons}"
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, msg) from exc


def parse_bbox(text: str) -> BBox:
    west, south, east, north = _numbers(text, 4, "bbox", "-73.9,45.4,-73.4,45.7")
    values = {"west": west, "south": south, "east": east, "north": north}
    return _parse(BBox, values, "bbox")


def parse_near(text: str) -> Near:
    lat, lng = _numbers(text, 2, "near", "45.50,-73.57")
    return _parse(Near, {"lat": lat, "lng": lng}, "near")


@router.get("/places", tags=["places"])
async def list_places(
    conn: ConnDep,
    bbox: Annotated[
        str | None,
        Query(
            description="Viewport as west,south,east,north in degrees; west > east crosses the "
            "antimeridian. Places without coordinates match only when it is left out.",
            examples=["-73.9,45.4,-73.4,45.7"],
        ),
    ] = None,
    presence: Annotated[
        PresenceFilter,
        Query(description="lead (no website or social only, the default), any, or one label"),
    ] = "lead",
    status_filter: Annotated[
        StatusInput | None, Query(alias="status", description="Only places with this status")
    ] = None,
    list_id: Annotated[
        int | None, Query(ge=1, le=2**63 - 1, description="Only places on this saved list")
    ] = None,
    q: Annotated[
        str | None, Query(max_length=100, description="Words of the name or address")
    ] = None,
    sort: Annotated[
        PlaceSort, Query(description="Best first; distance needs near; ties broken by id")
    ] = "score",
    near: Annotated[
        str | None, Query(description="lat,lng to measure distance from, for sort=distance")
    ] = None,
    limit: Annotated[int, Query(ge=1, le=place_store.MAX_LIMIT)] = 200,
    cursor: Annotated[str | None, Query(max_length=500)] = None,
) -> PlacesPage:
    """Places from every run, with each one's score, reasons and presence from the latest run
    that saw it, and counts by presence and status for the same filters without the limit."""
    filters = PlaceFilters(
        bbox=None if bbox is None else parse_bbox(bbox),
        presence=presence,
        status=status_filter,
        q=q,
        list_id=list_id,
    )
    point = None if near is None else parse_near(near)
    try:
        places, next_cursor = await place_store.search_places(
            conn, filters, sort=sort, near=point, limit=limit, cursor=cursor
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    counts = await place_store.count_places(conn, filters)
    return PlacesPage(places=places, next_cursor=next_cursor, counts=counts)


@router.get("/places/{place_id}", tags=["places"])
async def get_place(place_id: PlaceId, conn: ConnDep) -> PlaceDetail:
    """A place with everything known about it and the runs that found it, newest first."""
    place = await place_store.get_place(conn, place_id)
    if place is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No place {place_id}")
    return place


@router.get(
    "/places/{place_id}/photo",
    tags=["places"],
    response_class=Response,
    responses={
        200: {"content": {"image/jpeg": {}, "image/png": {}, "image/webp": {}, "image/gif": {}}},
        404: {"description": "The place has no photo, or it could not be fetched"},
    },
)
async def get_place_photo(place_id: PlaceId, pool: PoolDep, http: HttpDep) -> Response:
    """The place's photo, fetched by the API and cached 7 days; the browser never contacts the
    image host."""
    photo = await place_photo(pool, http, place_id)
    if photo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No photo for place {place_id}")
    headers = {"Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff"}
    return Response(photo.body, media_type=photo.content_type, headers=headers)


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
