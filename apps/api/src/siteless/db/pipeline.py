"""The pipeline board, follow-ups due, and the places behind list and pipeline exports (D20).

These read places across every run, so score and reasons are the latest sighting's.
"""

import base64
import binascii
import json
from collections.abc import Collection
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any, Literal

from psycopg import sql
from psycopg.rows import class_row
from pydantic import BaseModel, Field

from siteless.db.leads import PLACE_COLUMNS, PlaceRow
from siteless.db.places import (
    QUALIFIED_COLUMNS,
    PlaceFilters,
    PresenceFilter,
    filter_conditions,
    where_clause,
)
from siteless.db.pool import Conn
from siteless.models import PlaceStatus

DEFAULT_CARDS = 50
CLOSED = (PlaceStatus.WON, PlaceStatus.LOST)

type Due = Literal["today", "overdue", "week"]


class PipelineFilters(BaseModel):
    """The same filters as GET /places, without the viewport."""

    list_id: int | None = Field(default=None, ge=1, le=2**63 - 1, description="Only this list")
    presence: PresenceFilter = Field(
        default="lead", description="lead (no website or social only, the default), any, or one"
    )
    q: str | None = Field(default=None, max_length=100, description="Words of the name or address")
    crm: bool = Field(default=True, description="Only places in the CRM (the default); false: all")

    def for_status(self, status: PlaceStatus | None) -> PlaceFilters:
        return PlaceFilters(
            presence=self.presence,
            q=self.q,
            list_id=self.list_id,
            status=status,
            in_crm=True if self.crm else None,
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


class CrmLead(PlaceRow):
    last_activity_at: datetime | None = Field(description="The newest activity; null for none")
    list_ids: list[int] = Field(description="The lists the place is on")


# shortcut: the leads table loads every CRM place in one response and sorts and filters it in the
# browser; page it with a keyset cursor like the board once a CRM passes a few thousand places.
MAX_CRM_LEADS = 5000


class InvalidCursorError(ValueError):
    def __init__(self) -> None:
        super().__init__("cursor is not one this API returned; start again without it")


# The card order, as a row the keyset cursor can compare against.
CARD_KEY = sql.SQL("(coalesce(p.follow_up_at, 'infinity'::date), -p.score, p.id)")
AFTER_CURSOR = sql.SQL(
    "{key} > (coalesce(%(after_follow_up)s::date, 'infinity'::date),"
    " -%(after_score)s::int, %(after_id)s::bigint)"
).format(key=CARD_KEY)


async def _count_by_status(conn: Conn, filters: PlaceFilters) -> dict[PlaceStatus, int]:
    conditions, params = filter_conditions(filters)
    query = sql.SQL("SELECT p.status, count(*) FROM places p {where} GROUP BY 1").format(
        where=where_clause(conditions)
    )
    cursor = await conn.execute(query, params)
    return {PlaceStatus(status): count for status, count in await cursor.fetchall()}


async def _select(
    conn: Conn,
    conditions: list[sql.Composable],
    params: dict[str, Any],
    order: sql.Composable,
) -> list[PlaceRow]:
    query = sql.SQL("SELECT {columns} FROM places p {where} ORDER BY {order}").format(
        columns=QUALIFIED_COLUMNS, where=where_clause(conditions), order=order
    )
    async with conn.cursor(row_factory=class_row(PlaceRow)) as reader:
        await reader.execute(query, params)
        return await reader.fetchall()


async def board(conn: Conn, filters: PipelineFilters, *, limit: int = DEFAULT_CARDS) -> Pipeline:
    """Every column with its count and its first cards."""
    counts = await _count_by_status(conn, filters.for_status(None))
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
    place_filters = filters.for_status(status)
    conditions, params = filter_conditions(place_filters)
    if cursor is not None:
        conditions.append(AFTER_CURSOR)
        params.update(_after(cursor))
    page = CARD_KEY + sql.SQL(" LIMIT %(limit)s")
    rows = await _select(conn, conditions, {**params, "limit": limit + 1}, page)
    if count is None:
        count = sum((await _count_by_status(conn, place_filters)).values())
    cards = rows[:limit]
    more = len(rows) > limit
    return PipelineColumn(
        status=status, count=count, cards=cards, next_cursor=_cursor(cards[-1]) if more else None
    )


async def matching_places(
    conn: Conn,
    filters: PipelineFilters,
    status: PlaceStatus | None = None,
    *,
    ids: Collection[int] | None = None,
) -> list[PlaceRow]:
    """Every place matching the filters, and among `ids` when given, in board order (exports)."""
    conditions, params = filter_conditions(replace(filters.for_status(status), ids=ids))
    params["order"] = [str(each) for each in PlaceStatus]
    order = sql.SQL("array_position(%(order)s::text[], p.status), ") + CARD_KEY
    return await _select(conn, conditions, params, order)


async def follow_ups(conn: Conn, due: Due, today: date, *, limit: int = 200) -> FollowUps:
    """Open places whose follow-up falls in the window: on today, before it, or the next 7 days."""
    first, last = _window(due, today)
    where = """
        FROM places WHERE follow_up_at IS NOT NULL AND status <> ALL(%(closed)s)
          AND crm_added_at IS NOT NULL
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


async def crm_leads(conn: Conn, *, limit: int = MAX_CRM_LEADS) -> list[CrmLead]:
    """Every place in the CRM, newest added first, with its lists and latest activity."""
    query = sql.SQL("""
        SELECT {columns},
            (SELECT max(a.created_at) FROM activity a WHERE a.place_id = p.id) AS last_activity_at,
            array(SELECT lp.list_id FROM list_places lp WHERE lp.place_id = p.id ORDER BY 1)
                AS list_ids
        FROM places p WHERE p.crm_added_at IS NOT NULL
        ORDER BY p.crm_added_at DESC, p.id DESC LIMIT %(limit)s
    """).format(columns=QUALIFIED_COLUMNS)
    async with conn.cursor(row_factory=class_row(CrmLead)) as reader:
        await reader.execute(query, {"limit": limit})
        return await reader.fetchall()


def _window(due: Due, today: date) -> tuple[date | None, date]:
    """The first and last follow-up dates in the window, both inclusive; None is open-ended."""
    if due == "today":
        return today, today
    if due == "overdue":
        return None, today - timedelta(days=1)
    return today, today + timedelta(days=6)


def _cursor(card: PlaceRow) -> str:
    key = [card.follow_up_at.isoformat() if card.follow_up_at else None, card.score, card.id]
    return base64.urlsafe_b64encode(json.dumps(key).encode()).decode()


def _after(cursor: str) -> dict[str, Any]:
    try:
        follow_up, score, place_id = json.loads(base64.urlsafe_b64decode(cursor.encode()))
        return {
            "after_follow_up": None if follow_up is None else date.fromisoformat(follow_up),
            "after_score": int(score),
            "after_id": int(place_id),
        }
    except (ValueError, TypeError, binascii.Error) as exc:
        raise InvalidCursorError from exc
