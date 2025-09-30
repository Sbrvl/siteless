"""The places explorer: every place from every run, filtered by area, presence, status and text.

A place's score, reasons and presence are those of the latest run that saw it (places.score and
places.reasons hold the latest sighting's, decision D9), and they are what filters and sorts use.
Pages are keyset-paginated with an opaque cursor, so a page never repeats or skips a place while
earlier pages stay as they were.
"""

import base64
import binascii
import json
import math
from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Literal, get_args
from uuid import UUID

from psycopg import sql
from psycopg.rows import class_row, dict_row
from pydantic import BaseModel, Field, model_validator

from siteless.db.leads import PlaceRow, normalise_status
from siteless.db.pool import Conn
from siteless.db.queue import RunStatus
from siteless.geo import EARTH_RADIUS_KM
from siteless.models import PlaceStatus, Presence

PlaceSort = Literal["score", "rating", "reviews", "name", "distance"]
PresenceFilter = Literal["lead", "any", "none", "social_only", "has_site"]
LEAD_PRESENCES = (Presence.NONE, Presence.SOCIAL_ONLY)
MAX_LIMIT = 500
# Sorts with no value for a place put it last: below any rating, beyond any distance.
NO_RATING = -1.0
NO_DISTANCE_KM = 1e9
_BAD_CURSOR = "cursor is not one this API issued; leave it out to start from the first page"


class CursorError(ValueError):
    """The cursor was not issued for this sort, or not by this API."""


class BBox(BaseModel):
    """A viewport in degrees; west > east means it crosses the antimeridian."""

    west: float = Field(ge=-180, le=180)
    south: float = Field(ge=-90, le=90)
    east: float = Field(ge=-180, le=180)
    north: float = Field(ge=-90, le=90)

    @model_validator(mode="after")
    def _south_below_north(self) -> "BBox":
        if self.south > self.north:
            msg = f"south ({self.south}) is above north ({self.north})"
            raise ValueError(msg)
        return self


class Near(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


@dataclass(frozen=True, kw_only=True)
class PlaceFilters:
    bbox: BBox | None = None
    presence: PresenceFilter = "lead"
    status: PlaceStatus | None = None
    q: str | None = None
    list_id: int | None = None
    in_crm: bool | None = None
    ids: Collection[int] | None = None


class PlaceCounts(BaseModel):
    total: int = Field(description="Places matching every filter, bbox included, without limit")
    presence: dict[Presence, int] = Field(description="Of those, how many per web presence")
    status: dict[PlaceStatus, int] = Field(description="Of those, how many per lead status")


class PlacesPage(BaseModel):
    places: list[PlaceRow]
    next_cursor: str | None = Field(
        description="Pass as `cursor` for the next page; null on the last page"
    )
    counts: PlaceCounts


class PlaceSighting(BaseModel):
    """One run that found the place, with the score it gave it."""

    run_id: UUID
    niche: str
    region: str
    country: str
    run_status: RunStatus
    created_at: datetime
    score: int
    reasons: list[str]
    is_new: bool = Field(description="Whether this run was the first to find the place")


class PlaceDetail(PlaceRow):
    runs: list[PlaceSighting] = Field(description="The runs that found the place, newest first")


@dataclass(frozen=True)
class _Order:
    expression: sql.Composable
    descending: bool
    pg_type: str


def _distance() -> sql.Composable:
    """Haversine km from the `near` point, or NO_DISTANCE_KM for a place with no position."""
    return sql.SQL(
        "coalesce(2 * {r} * asin(sqrt("
        "power(sin(radians(p.lat - %(near_lat)s) / 2), 2)"
        " + cos(radians(%(near_lat)s)) * cos(radians(p.lat))"
        " * power(sin(radians(p.lng - %(near_lng)s) / 2), 2))), {none})"
    ).format(r=sql.Literal(EARTH_RADIUS_KM), none=sql.Literal(NO_DISTANCE_KM))


_ORDERS: dict[PlaceSort, _Order] = {
    "score": _Order(sql.SQL("p.score"), descending=True, pg_type="integer"),
    "rating": _Order(
        sql.SQL("coalesce(p.rating, {})").format(sql.Literal(NO_RATING)), True, "real"
    ),
    "reviews": _Order(sql.SQL("p.review_count"), descending=True, pg_type="integer"),
    "name": _Order(sql.SQL("p.name_key"), descending=False, pg_type="text"),
    "distance": _Order(_distance(), descending=False, pg_type="float8"),
}


def status_condition(status: PlaceStatus | str) -> tuple[sql.Composable, dict[str, Any]]:
    """The one place the status filter is written, so a change to statuses changes it once.

    "skipped", the name before decision D20, matches the places now called lost.
    """
    return sql.SQL("p.status = %(status)s"), {"status": normalise_status(status)}


def _like_pattern(text: str) -> str:
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _bbox_conditions(box: BBox) -> tuple[list[sql.Composable], dict[str, Any]]:
    # A viewport across the antimeridian is two ranges of longitude.
    lng = (
        sql.SQL("(p.lng >= %(west)s OR p.lng <= %(east)s)")
        if box.west > box.east
        else sql.SQL("p.lng BETWEEN %(west)s AND %(east)s")
    )
    conditions: list[sql.Composable] = [sql.SQL("p.lat BETWEEN %(south)s AND %(north)s"), lng]
    return conditions, box.model_dump()


def filter_conditions(filters: PlaceFilters) -> tuple[list[sql.Composable], dict[str, Any]]:
    conditions: list[sql.Composable] = []
    params: dict[str, Any] = {}
    if filters.bbox is not None:
        conditions, params = _bbox_conditions(filters.bbox)
    if filters.presence == "lead":
        conditions.append(sql.SQL("p.presence = ANY(%(presences)s)"))
        params["presences"] = [p.value for p in LEAD_PRESENCES]
    elif filters.presence != "any":
        conditions.append(sql.SQL("p.presence = %(presence)s"))
        params["presence"] = filters.presence
    if filters.status is not None:
        condition, status_params = status_condition(filters.status)
        conditions.append(condition)
        params.update(status_params)
    if filters.list_id is not None:
        conditions.append(
            sql.SQL(
                "EXISTS (SELECT 1 FROM list_places lp"
                " WHERE lp.list_id = %(list_id)s AND lp.place_id = p.id)"
            )
        )
        params["list_id"] = filters.list_id
    if filters.in_crm is not None:
        conditions.append(
            sql.SQL("p.crm_added_at IS NOT NULL" if filters.in_crm else "p.crm_added_at IS NULL")
        )
    if filters.ids is not None:
        conditions.append(sql.SQL("p.id = ANY(%(ids)s)"))
        params["ids"] = list(filters.ids)
    text = (filters.q or "").strip().lower()
    if text:
        # A substring of the name or address, or a close spelling of a word in the name.
        conditions.append(
            sql.SQL(
                "(p.name_key LIKE %(q_like)s OR p.address_key LIKE %(q_like)s"
                " OR %(q)s <%% p.name_key)"
            )
        )
        params.update(q=text, q_like=_like_pattern(text))
    return conditions, params


def where_clause(conditions: list[sql.Composable]) -> sql.Composable:
    if not conditions:
        return sql.SQL("")
    return sql.SQL("WHERE ") + sql.SQL(" AND ").join(conditions)


QUALIFIED_COLUMNS = sql.SQL(", ").join(sql.Identifier("p", name) for name in PlaceRow.model_fields)


def _near_key(near: Near | None) -> list[float] | None:
    return None if near is None else [near.lat, near.lng]


def encode_cursor(sort: PlaceSort, near: Near | None, value: object, place_pk: int) -> str:
    raw = json.dumps({"sort": sort, "near": _near_key(near), "value": value, "id": place_pk})
    return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def decode_cursor(cursor: str, sort: PlaceSort, near: Near | None) -> tuple[object, int]:
    """The (sort value, place id) a page starts after; CursorError if it is not for this sort."""
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        decoded = json.loads(base64.urlsafe_b64decode(padded.encode()))
    except (binascii.Error, ValueError) as exc:
        raise CursorError(_BAD_CURSOR) from exc
    if not isinstance(decoded, dict) or not _well_formed(decoded):
        raise CursorError(_BAD_CURSOR)
    if decoded["sort"] != sort or decoded["near"] != _near_key(near):
        msg = "cursor belongs to another sort or near point; leave it out to start again"
        raise CursorError(msg)
    return decoded["value"], decoded["id"]


_INT4 = 2**31
_INT8 = 2**63
_FLOAT4_MAX = 3.4028234663852886e38


def _number(value: object) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool) and math.isfinite(value)


def _value_fits(sort: str, value: object) -> bool:
    """Whether a cursor value has the type and range Postgres holds for that sort's column."""
    if sort in ("score", "reviews"):
        return isinstance(value, int) and not isinstance(value, bool) and -_INT4 <= value < _INT4
    if sort == "rating":
        return _number(value) and abs(value) <= _FLOAT4_MAX  # type: ignore[arg-type]
    if sort == "distance":
        return _number(value)
    return sort == "name" and isinstance(value, str)


def _well_formed(decoded: dict[str, Any]) -> bool:
    sort, place_pk = decoded.get("sort"), decoded.get("id")
    return (
        sort in get_args(PlaceSort)
        and _value_fits(str(sort), decoded.get("value"))
        and isinstance(place_pk, int)
        and not isinstance(place_pk, bool)
        and 0 < place_pk < _INT8
    )


async def search_places(
    conn: Conn,
    filters: PlaceFilters,
    *,
    sort: PlaceSort = "score",
    near: Near | None = None,
    limit: int = 200,
    cursor: str | None = None,
) -> tuple[list[PlaceRow], str | None]:
    """One page of places and the next page's cursor (None on the last page).

    Raises ValueError for sort=distance without `near`, CursorError for a foreign cursor.
    """
    if sort == "distance" and near is None:
        msg = "sort=distance needs near=lat,lng, the point to measure from"
        raise ValueError(msg)
    order = _ORDERS[sort]
    conditions, params = filter_conditions(filters)
    if near is not None:
        params.update(near_lat=near.lat, near_lng=near.lng)
    if cursor is not None:
        value, after_id = decode_cursor(cursor, sort, near)
        conditions.append(
            sql.SQL("({expr}, p.id) {compare} (%(after_value)s::{pg_type}, %(after_id)s)").format(
                expr=order.expression,
                compare=sql.SQL("<" if order.descending else ">"),
                pg_type=sql.SQL(order.pg_type),
            )
        )
        params.update(after_value=value, after_id=after_id)
    limit = max(1, min(limit, MAX_LIMIT))
    direction = sql.SQL("DESC" if order.descending else "ASC")
    query = sql.SQL(
        "SELECT {columns}, {expr} AS sort_value FROM places p {where}"
        " ORDER BY {expr} {direction}, p.id {direction} LIMIT %(limit)s"
    ).format(
        columns=QUALIFIED_COLUMNS,
        expr=order.expression,
        where=where_clause(conditions),
        direction=direction,
    )
    async with conn.cursor(row_factory=dict_row) as rows:
        await rows.execute(query, {**params, "limit": limit + 1})
        found = await rows.fetchall()
    page = found[:limit]
    next_cursor = None
    if len(found) > limit:
        next_cursor = encode_cursor(sort, near, page[-1]["sort_value"], page[-1]["id"])
    return [PlaceRow.model_validate(row) for row in page], next_cursor


async def count_places(conn: Conn, filters: PlaceFilters) -> PlaceCounts:
    """How many places match the filters, bbox included, by presence and by status."""
    conditions, params = filter_conditions(filters)
    query = sql.SQL(
        "SELECT p.presence, p.status, count(*) FROM places p {where} GROUP BY 1, 2"
    ).format(where=where_clause(conditions))
    cursor = await conn.execute(query, params)
    presence = dict.fromkeys(Presence, 0)
    status = dict.fromkeys(PlaceStatus, 0)
    for label, place_status, count in await cursor.fetchall():
        presence[Presence(label)] += count
        status[PlaceStatus(place_status)] += count
    return PlaceCounts(total=sum(presence.values()), presence=presence, status=status)


async def get_place(conn: Conn, place_pk: int) -> PlaceDetail | None:
    """A place with the runs that found it, newest first; None when there is no such place."""
    query = sql.SQL("SELECT {columns} FROM places p WHERE p.id = %s").format(
        columns=QUALIFIED_COLUMNS
    )
    async with conn.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(query, (place_pk,))
        place = await cursor.fetchone()
    if place is None:
        return None
    async with conn.cursor(row_factory=class_row(PlaceSighting)) as cursor:
        await cursor.execute(
            """
            SELECT r.id AS run_id, r.niche, r.region, r.country, r.status AS run_status,
                   r.created_at, rp.score, rp.reasons, rp.is_new
            FROM run_places rp JOIN runs r ON r.id = rp.run_id
            WHERE rp.place_id = %s ORDER BY r.created_at DESC, r.id
            """,
            (place_pk,),
        )
        runs = await cursor.fetchall()
    return PlaceDetail.model_validate({**place, "runs": runs})
