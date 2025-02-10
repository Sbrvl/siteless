"""The pipeline board, follow-ups due, and the places behind list and pipeline exports (D20).

These read places across every run, so score and reasons are the latest sighting's.
"""

import base64
import binascii
import json
from datetime import date, timedelta
from typing import Any, Literal

from psycopg import sql
from psycopg.rows import class_row
from pydantic import BaseModel, Field

from siteless.db.leads import PLACE_COLUMNS, PlaceRow
from siteless.db.pool import Conn
from siteless.models import PlaceStatus, Presence

DEFAULT_CARDS = 50
CLOSED = (PlaceStatus.WON, PlaceStatus.LOST)

PresenceFilter = Presence | Literal["any"]
type Due = Literal["today", "overdue", "week"]


class PipelineFilters(BaseModel):
    list_id: int | None = Field(default=None, ge=1, le=2**63 - 1, description="Only this list")
    presence: PresenceFilter | None = Field(
        default=None, description="Leads (no website or social only) when absent; any for all"
    )
    q: str | None = Field(
        default=None, max_length=200, description="Text in the name, city or address"
    )


class PipelineColumn(BaseModel):
    status: PlaceStatus
    count: int = Field(description="Places in this column that match the filters")
    cards: list[PlaceRow] = Field(description="Follow-up date first (soonest), then best score")
    next_cursor: str | None = Field(description="Pass as cursor for this column's next cards")


class Pipeline(BaseModel):
    columns: list[PipelineColumn] = Field(description="One per status, in pipeline order")


class FollowUps(BaseModel):
    due: Due
    today: date = Field(description="The caller's date the window was computed from")
    count: int = Field(description="Follow-ups in the window, even past the limit")
    places: list[PlaceRow] = Field(description="Soonest first; won and lost places left out")


class InvalidCursorError(ValueError):
    def __init__(self) -> None:
        super().__init__("cursor is not one this API returned; start again without it")


MATCHES = sql.SQL("""
(%(list_id)s::bigint IS NULL OR EXISTS (
    SELECT 1 FROM list_places lp WHERE lp.list_id = %(list_id)s AND lp.place_id = places.id))
AND CASE WHEN %(presence)s::text IS NULL THEN presence <> 'has_site'
         WHEN %(presence)s = 'any' THEN true
         ELSE presence = %(presence)s END
AND (%(q)s::text IS NULL
     OR strpos(lower(name || ' ' || city || ' ' || address), lower(%(q)s)) > 0)
AND (%(status)s::text IS NULL OR status = %(status)s)
""")

# The card order, as a row the keyset cursor can compare against.
CARD_KEY = sql.SQL("(coalesce(follow_up_at, 'infinity'::date), -score, id)")

COLUMN_PAGE = sql.SQL("""
SELECT {columns} FROM places WHERE {matches}
  AND (%(after_id)s::bigint IS NULL OR {key} > (
      coalesce(%(after_follow_up)s::date, 'infinity'::date), -%(after_score)s::int, %(after_id)s))
ORDER BY {key} LIMIT %(limit)s
""").format(columns=PLACE_COLUMNS, matches=MATCHES, key=CARD_KEY)

EVERY_MATCH = sql.SQL("""
SELECT {columns} FROM places WHERE {matches}
ORDER BY array_position(%(order)s::text[], status), {key}
""").format(columns=PLACE_COLUMNS, matches=MATCHES, key=CARD_KEY)

COUNTS = sql.SQL("SELECT status, count(*) FROM places WHERE {matches} GROUP BY status").format(
    matches=MATCHES
)


async def board(conn: Conn, filters: PipelineFilters, *, limit: int = DEFAULT_CARDS) -> Pipeline:
    """Every column with its count and its first cards."""
    cursor = await conn.execute(COUNTS, _params(filters))
    counts = {PlaceStatus(status): count for status, count in await cursor.fetchall()}
    columns = [
        await column(conn, status, filters, limit=limit, count=counts.get(status, 0))
        for status in PlaceStatus
    ]
    return Pipeline(columns=columns)


async def column(
    conn: Conn,
    status: PlaceStatus,
    filters: PipelineFilters,
    *,
    cursor: str | None = None,
    limit: int = DEFAULT_CARDS,
    count: int | None = None,
) -> PipelineColumn:
    """One column's cards after the cursor; InvalidCursorError for a cursor it did not make."""
    params = {**_params(filters, status), **_after(cursor), "limit": limit + 1}
    async with conn.cursor(row_factory=class_row(PlaceRow)) as reader:
        await reader.execute(COLUMN_PAGE, params)
        rows = await reader.fetchall()
    if count is None:
        counted = await conn.execute(COUNTS, _params(filters, status))
        count = sum(found for _, found in await counted.fetchall())
    cards = rows[:limit]
    more = len(rows) > limit
    return PipelineColumn(
        status=status, count=count, cards=cards, next_cursor=_cursor(cards[-1]) if more else None
    )


async def matching_places(
    conn: Conn, filters: PipelineFilters, status: PlaceStatus | None = None
) -> list[PlaceRow]:
    """Every place matching the filters, in board order, for exports."""
    params = {**_params(filters, status), "order": [str(each) for each in PlaceStatus]}
    async with conn.cursor(row_factory=class_row(PlaceRow)) as reader:
        await reader.execute(EVERY_MATCH, params)
        return await reader.fetchall()


async def follow_ups(conn: Conn, due: Due, today: date, *, limit: int = 200) -> FollowUps:
    """Open places whose follow-up falls in the window: on today, before it, or the next 7 days."""
    first, last = _window(due, today)
    where = """
        FROM places WHERE follow_up_at IS NOT NULL AND status <> ALL(%(closed)s)
          AND (%(first)s::date IS NULL OR follow_up_at >= %(first)s) AND follow_up_at <= %(last)s
    """
    params = {"closed": [str(s) for s in CLOSED], "first": first, "last": last, "limit": limit}
    counted = await conn.execute(f"SELECT count(*) {where}", params)
    row = await counted.fetchone()
    assert row is not None
    order = " ORDER BY follow_up_at, -score, id LIMIT %(limit)s"
    query = sql.SQL("SELECT {columns} " + where + order)
    async with conn.cursor(row_factory=class_row(PlaceRow)) as reader:
        await reader.execute(query.format(columns=PLACE_COLUMNS), params)
        places = await reader.fetchall()
    return FollowUps(due=due, today=today, count=row[0], places=places)


def _window(due: Due, today: date) -> tuple[date | None, date]:
    """The first and last follow-up dates in the window, both inclusive; None is open-ended."""
    if due == "today":
        return today, today
    if due == "overdue":
        return None, today - timedelta(days=1)
    return today, today + timedelta(days=6)


def _params(filters: PipelineFilters, status: PlaceStatus | None = None) -> dict[str, Any]:
    q = filters.q.strip() if filters.q else None
    return {
        "list_id": filters.list_id,
        "presence": filters.presence,
        "q": q or None,
        "status": status,
    }


def _cursor(card: PlaceRow) -> str:
    key = [card.follow_up_at.isoformat() if card.follow_up_at else None, card.score, card.id]
    return base64.urlsafe_b64encode(json.dumps(key).encode()).decode()


def _after(cursor: str | None) -> dict[str, Any]:
    if cursor is None:
        return {"after_follow_up": None, "after_score": None, "after_id": None}
    try:
        follow_up, score, place_id = json.loads(base64.urlsafe_b64decode(cursor.encode()))
        return {
            "after_follow_up": None if follow_up is None else date.fromisoformat(follow_up),
            "after_score": int(score),
            "after_id": int(place_id),
        }
    except (ValueError, TypeError, binascii.Error) as exc:
        raise InvalidCursorError from exc
