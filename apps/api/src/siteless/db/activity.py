"""What happened to a place: status, note, follow-up and list changes, logged calls and drafted
pitches (D20, D23)."""

from collections.abc import Sequence
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Literal

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, TypeAdapter

from siteless.db.pool import Conn
from siteless.models import PlaceStatus


class StatusDetail(BaseModel):
    previous: PlaceStatus
    status: PlaceStatus


class NoteDetail(BaseModel):
    note: str = Field(description="The note as it reads after the change; empty when cleared")


class FollowUpDetail(BaseModel):
    previous: date | None
    follow_up_at: date | None = Field(description="The new follow-up date; null when cleared")


class ListDetail(BaseModel):
    action: Literal["added", "removed"]
    list_id: int
    list_name: str = Field(description="The list's name at the time, kept after a rename")


class CallOutcome(StrEnum):
    NO_ANSWER = "no_answer"
    TALKED = "talked"
    VOICEMAIL = "voicemail"


class CallDetail(BaseModel):
    outcome: CallOutcome
    note: str = Field(default="", max_length=2000)


class PitchDetail(BaseModel):
    channel: Literal["email", "call"]
    language: str = Field(description="BCP-47 primary language code the pitch is written in")
    drafter: Literal["template", "llm"]


type Detail = StatusDetail | NoteDetail | FollowUpDetail | ListDetail | CallDetail | PitchDetail

KINDS: dict[type[BaseModel], str] = {
    StatusDetail: "status",
    NoteDetail: "note",
    FollowUpDetail: "follow_up",
    ListDetail: "list",
    CallDetail: "call",
    PitchDetail: "pitch",
}


class Entry(BaseModel):
    id: int
    place_id: int
    created_at: datetime


class StatusEntry(Entry):
    kind: Literal["status"]
    detail: StatusDetail


class NoteEntry(Entry):
    kind: Literal["note"]
    detail: NoteDetail


class FollowUpEntry(Entry):
    kind: Literal["follow_up"]
    detail: FollowUpDetail


class ListEntry(Entry):
    kind: Literal["list"]
    detail: ListDetail


class CallEntry(Entry):
    kind: Literal["call"]
    detail: CallDetail


class PitchEntry(Entry):
    kind: Literal["pitch"]
    detail: PitchDetail


Activity = Annotated[
    StatusEntry | NoteEntry | FollowUpEntry | ListEntry | CallEntry | PitchEntry,
    Field(discriminator="kind"),
]
_ACTIVITY: TypeAdapter[Activity] = TypeAdapter(Activity)


class ActivityPage(BaseModel):
    items: list[Activity] = Field(description="Newest first")
    next_cursor: int | None = Field(
        description="Pass as cursor for the next, older page; null on the last page"
    )


async def record(conn: Conn, entries: Sequence[tuple[int, Detail]]) -> None:
    """Append (place id, detail) rows; call it inside the transaction that made the change."""
    async with conn.cursor() as cursor:
        await cursor.executemany(
            "INSERT INTO activity (place_id, kind, detail) VALUES (%s, %s, %s)",
            [(place_id, KINDS[type(detail)], _json(detail)) for place_id, detail in entries],
        )
    worked = [place_id for place_id, detail in entries if not _left_a_list(detail)]
    await add_to_crm(conn, worked)


def _left_a_list(detail: Detail) -> bool:
    """Taking a place off a list is not working it, so it does not add the place to the CRM."""
    return isinstance(detail, ListDetail) and detail.action == "removed"


async def add_to_crm(conn: Conn, place_ids: Sequence[int]) -> None:
    """Working a place (a list, a call, a pitch) adds it to the CRM if it was not in it (D26)."""
    await conn.execute(
        "UPDATE places SET crm_added_at = now() WHERE id = ANY(%s) AND crm_added_at IS NULL",
        (list(place_ids),),
    )


async def log_call(conn: Conn, place_id: int, call: CallDetail) -> Activity | None:
    """Log a call to a place; None when there is no such place."""
    query = """
        INSERT INTO activity (place_id, kind, detail)
        SELECT id, 'call', %s FROM places WHERE id = %s
        RETURNING id, place_id, kind, detail, created_at
    """
    async with conn.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(query, (_json(call), place_id))
        row = await cursor.fetchone()
    await add_to_crm(conn, [place_id])
    return None if row is None else _ACTIVITY.validate_python(row)


async def place_activity(
    conn: Conn, place_id: int, *, cursor: int | None = None, limit: int = 50
) -> ActivityPage:
    """One page of a place's activity, newest first, older than the cursor when one is given."""
    query = """
        SELECT id, place_id, kind, detail, created_at FROM activity
        WHERE place_id = %s AND (%s::bigint IS NULL OR id < %s)
        ORDER BY id DESC LIMIT %s
    """
    async with conn.cursor(row_factory=dict_row) as reader:
        await reader.execute(query, (place_id, cursor, cursor, limit + 1))
        rows = await reader.fetchall()
    items = [_ACTIVITY.validate_python(row) for row in rows[:limit]]
    return ActivityPage(items=items, next_cursor=items[-1].id if len(rows) > limit else None)


def _json(detail: Detail) -> Jsonb:
    return Jsonb(detail.model_dump(mode="json"))
