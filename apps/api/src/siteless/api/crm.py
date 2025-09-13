"""The light CRM over HTTP: activity, pipeline board, follow-ups, lists and their exports (D20)."""

from collections.abc import Sequence
from typing import Annotated, Any, Never

from fastapi import APIRouter, HTTPException, Path, Query, Response
from fastapi import status as http

from siteless.api.deps import ConnDep
from siteless.api.routes import PlaceId, SelectedIds
from siteless.api.schemas import (
    CallLog,
    ExportSelection,
    IsoDate,
    ListCreate,
    PlaceSelection,
    StatusInput,
)
from siteless.db import activity, lists, pipeline
from siteless.db import leads as lead_store
from siteless.db.activity import Activity, ActivityPage, CallDetail
from siteless.db.leads import PlaceRow
from siteless.db.lists import ListNameTakenError, MembershipChange, PlaceList, UnknownPlacesError
from siteless.db.pipeline import (
    CrmLead,
    Due,
    FollowUps,
    InvalidCursorError,
    Pipeline,
    PipelineColumn,
    PipelineFilters,
)
from siteless.db.pool import Conn
from siteless.exporters import EXPORTS, ExportFormat

router = APIRouter()

ListId = Annotated[int, Path(ge=1, le=2**63 - 1)]
Cards = Annotated[int, Query(ge=1, le=200, description="Cards per column")]
Filters = Annotated[PipelineFilters, Query()]
EXPORT_RESPONSES: dict[int | str, dict[str, Any]] = {
    200: {"content": {"text/csv": {}, "application/json": {}}}
}


@router.get("/places/{place_id}/activity", tags=["activity"])
async def place_activity(
    place_id: PlaceId,
    conn: ConnDep,
    cursor: Annotated[
        int | None, Query(ge=1, description="next_cursor of the previous page")
    ] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ActivityPage:
    """A place's status, note, follow-up, list and call history, newest first."""
    if not await lead_store.place_exists(conn, place_id):
        raise HTTPException(http.HTTP_404_NOT_FOUND, f"No place {place_id}")
    return await activity.place_activity(conn, place_id, cursor=cursor, limit=limit)


@router.post("/places/{place_id}/activity", status_code=http.HTTP_201_CREATED, tags=["activity"])
async def log_call(place_id: PlaceId, body: CallLog, conn: ConnDep) -> Activity:
    """Log a call to a place and how it went."""
    entry = await activity.log_call(
        conn, place_id, CallDetail(outcome=body.outcome, note=body.note)
    )
    if entry is None:
        raise HTTPException(http.HTTP_404_NOT_FOUND, f"No place {place_id}")
    return entry


@router.get("/pipeline", tags=["pipeline"])
async def get_pipeline(conn: ConnDep, filters: Filters, limit: Cards = 50) -> Pipeline:
    """Every status as a column, with its count and first cards; page on with the column route."""
    return await pipeline.board(conn, filters, limit=limit)


@router.get(
    "/pipeline/export", tags=["pipeline"], response_class=Response, responses=EXPORT_RESPONSES
)
async def export_pipeline(
    conn: ConnDep,
    filters: Filters,
    status: StatusInput | None = None,
    format: ExportFormat = "csv",
    ids: SelectedIds = None,
) -> Response:
    """The board's places (one status, or all) with its filters, or only the selected ones."""
    places = await pipeline.matching_places(conn, filters, status)
    if ids is not None:
        picked = set(ids)
        places = [place for place in places if place.id in picked]
    return _download(places, format, f"siteless-pipeline-{status or 'all'}")


@router.post(
    "/pipeline/export", tags=["pipeline"], response_class=Response, responses=EXPORT_RESPONSES
)
async def export_selection(
    selection: ExportSelection, conn: ConnDep, format: ExportFormat = "csv"
) -> Response:
    """The selected CRM places, in board order; the ids ride in the body, so any number fits."""
    picked = set(selection.ids)
    places = await pipeline.matching_places(conn, PipelineFilters(presence="any"))
    selected = [place for place in places if place.id in picked]
    return _download(selected, format, "siteless-pipeline-selection")


@router.get("/pipeline/columns/{status}", tags=["pipeline"])
async def get_pipeline_column(
    status: StatusInput,
    conn: ConnDep,
    filters: Filters,
    cursor: str | None = None,
    limit: Cards = 50,
) -> PipelineColumn:
    """More cards of one column, after the next_cursor it returned."""
    try:
        return await pipeline.column(conn, status, filters, cursor=cursor, limit=limit)
    except InvalidCursorError as exc:
        raise HTTPException(http.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc


@router.get("/crm/leads", tags=["pipeline"])
async def get_crm_leads(conn: ConnDep) -> list[CrmLead]:
    """Every place in the CRM (added, or worked), newest first, with its lists and last activity."""
    return await pipeline.crm_leads(conn)


@router.get("/follow-ups", tags=["pipeline"])
async def follow_ups(
    conn: ConnDep,
    due: Due,
    today: Annotated[IsoDate, Query(description="The caller's local date, as YYYY-MM-DD")],
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
) -> FollowUps:
    """Open places to get back to: due today, overdue, or due within the next seven days."""
    return await pipeline.follow_ups(conn, due, today, limit=limit)


@router.get("/lists", tags=["lists"])
async def all_lists(conn: ConnDep) -> list[PlaceList]:
    return await lists.all_lists(conn)


@router.post("/lists", status_code=http.HTTP_201_CREATED, tags=["lists"])
async def create_list(body: ListCreate, conn: ConnDep) -> PlaceList:
    try:
        return await lists.create_list(conn, body.name)
    except ListNameTakenError as exc:
        raise HTTPException(http.HTTP_409_CONFLICT, str(exc)) from exc


@router.get("/lists/{list_id}", tags=["lists"])
async def get_list(list_id: ListId, conn: ConnDep) -> PlaceList:
    return await _require_list(conn, list_id)


@router.patch("/lists/{list_id}", tags=["lists"])
async def rename_list(list_id: ListId, body: ListCreate, conn: ConnDep) -> PlaceList:
    try:
        renamed = await lists.rename_list(conn, list_id, body.name)
    except ListNameTakenError as exc:
        raise HTTPException(http.HTTP_409_CONFLICT, str(exc)) from exc
    return renamed or _no_list(list_id)


@router.delete("/lists/{list_id}", status_code=http.HTTP_204_NO_CONTENT, tags=["lists"])
async def delete_list(list_id: ListId, conn: ConnDep) -> None:
    """Delete the list; its places stay, and their activity records that they left it."""
    if not await lists.delete_list(conn, list_id):
        _no_list(list_id)


@router.post("/lists/{list_id}/places", tags=["lists"])
async def add_to_list(list_id: ListId, body: PlaceSelection, conn: ConnDep) -> MembershipChange:
    """Add places; ids already on the list are left as they are."""
    try:
        change = await lists.add_places(conn, list_id, body.ids)
    except UnknownPlacesError as exc:
        raise HTTPException(http.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return change or _no_list(list_id)


@router.post("/lists/{list_id}/places/remove", tags=["lists"])
async def remove_from_list(
    list_id: ListId, body: PlaceSelection, conn: ConnDep
) -> MembershipChange:
    """Remove places; ids not on the list are ignored."""
    try:
        change = await lists.remove_places(conn, list_id, body.ids)
    except UnknownPlacesError as exc:
        raise HTTPException(http.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return change or _no_list(list_id)


@router.get(
    "/lists/{list_id}/export", tags=["lists"], response_class=Response, responses=EXPORT_RESPONSES
)
async def export_list(list_id: ListId, conn: ConnDep, format: ExportFormat = "csv") -> Response:
    """Every place on the list, whatever its presence or CRM membership, in board order."""
    await _require_list(conn, list_id)
    places = await pipeline.matching_places(
        conn, PipelineFilters(list_id=list_id, presence="any", crm=False)
    )
    return _download(places, format, f"siteless-list-{list_id}")


async def _require_list(conn: Conn, list_id: int) -> PlaceList:
    return await lists.get_list(conn, list_id) or _no_list(list_id)


def _no_list(list_id: int) -> Never:
    raise HTTPException(http.HTTP_404_NOT_FOUND, f"No list {list_id}")


def _download(places: Sequence[PlaceRow], format: ExportFormat, stem: str) -> Response:
    render, media_type, extension = EXPORTS[format]
    disposition = f'attachment; filename="{stem}.{extension}"'
    return Response(
        render(places), media_type=media_type, headers={"Content-Disposition": disposition}
    )
