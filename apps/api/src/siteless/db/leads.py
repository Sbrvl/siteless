"""Reading a run's leads back, filtered and sorted, and triaging a place (decision D14)."""

from collections.abc import Collection
from datetime import datetime
from enum import StrEnum
from typing import Literal, get_args
from uuid import UUID

import phonenumbers
from psycopg import sql
from psycopg.rows import class_row
from pydantic import BaseModel, Field, computed_field

from siteless.db.pool import Conn
from siteless.models import Presence, SourceName

LeadSort = Literal[
    "score",
    "-score",
    "name",
    "-name",
    "rating",
    "-rating",
    "review_count",
    "-review_count",
    "first_seen_at",
    "-first_seen_at",
]
SORTS = frozenset(get_args(LeadSort))


class PlaceStatus(StrEnum):
    NEW = "new"
    CONTACTED = "contacted"
    SKIPPED = "skipped"
    WON = "won"


class PlaceRow(BaseModel):
    id: int
    place_id: str | None
    cid: str | None = None
    name: str
    address: str
    city: str
    region: str
    country: str
    lat: float | None
    lng: float | None
    phone: str | None
    phone_e164: str | None
    website: str | None
    source: SourceName = Field(
        default="serper", description="Where the place was last seen: serper or osm"
    )
    presence: Presence
    signals: list[str]
    category: str
    rating: float | None
    review_count: int
    score: int
    reasons: list[str]
    status: PlaceStatus
    note: str
    # Read to know whether a photo exists, never sent: the API serves the image (GET /photo).
    thumbnail_url: str | None = Field(default=None, exclude=True)
    opening_hours: dict[str, str] | None = Field(
        default=None,
        description="Opening hours as Google lists them, day name to text; null if unknown",
    )
    price_level: str | None = Field(default=None, description="Google's price band, e.g. $$")
    description: str | None = None
    first_seen_at: datetime
    last_seen_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def has_photo(self) -> bool:
        """Whether GET /places/{id}/photo may have an image to serve."""
        return self.thumbnail_url is not None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def maps_url(self) -> str | None:
        """The place on Google Maps, built from its numeric Google id (cid)."""
        return (
            f"https://www.google.com/maps?cid={self.cid}"
            if self.cid and self.cid.isascii() and self.cid.isdigit()
            else None
        )

    @computed_field  # type: ignore[prop-decorator]
    @property
    def phone_display(self) -> str | None:
        """The stored E.164 number in international format, for people to read and dial."""
        if self.phone_e164 is None:
            return None
        number = phonenumbers.parse(self.phone_e164)
        return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.INTERNATIONAL)


class LeadRow(PlaceRow):
    is_new: bool


# Scored against the run's own niche, so read from run_places; the rest is shared place facts.
PER_RUN = frozenset({"score", "reasons"})


def _column(name: str) -> sql.Identifier:
    return sql.Identifier("rp" if name in PER_RUN else "p", name)


COLUMNS = sql.SQL(", ").join(_column(name) for name in PlaceRow.model_fields)

RUN_LEADS = sql.SQL("""
SELECT {columns}, rp.is_new FROM run_places rp JOIN places p ON p.id = rp.place_id
WHERE rp.run_id = %(run_id)s AND rp.score >= %(min_score)s
  AND (%(presence)s::text IS NULL OR p.presence = %(presence)s)
  AND (NOT %(new_only)s OR rp.is_new)
  AND (%(ids)s::bigint[] IS NULL OR p.id = ANY(%(ids)s))
ORDER BY {field} {direction} NULLS LAST, p.id
""")


async def run_leads(
    conn: Conn,
    run_id: UUID,
    *,
    presence: Presence | None = None,
    min_score: int = 0,
    new_only: bool = False,
    sort: LeadSort = "-score",
    ids: Collection[int] | None = None,
) -> list[LeadRow]:
    """The run's leads; with `ids`, only those places (ids outside the run match nothing)."""
    if sort not in SORTS:
        msg = f"Cannot sort leads by {sort!r}; use one of {', '.join(sorted(SORTS))}"
        raise ValueError(msg)
    query = RUN_LEADS.format(
        columns=COLUMNS,
        field=_column(sort.lstrip("-")),
        direction=sql.SQL("DESC" if sort.startswith("-") else "ASC"),
    )
    params = {
        "run_id": run_id,
        "min_score": min_score,
        "presence": presence,
        "new_only": new_only,
        "ids": None if ids is None else list(ids),
    }
    async with conn.cursor(row_factory=class_row(LeadRow)) as cursor:
        await cursor.execute(query, params)
        return await cursor.fetchall()


async def update_place(
    conn: Conn, place_pk: int, *, status: PlaceStatus | None, note: str | None
) -> PlaceRow | None:
    """Change a place's triage status and/or note; None when no such place exists."""
    query = sql.SQL("""
        UPDATE places SET status = coalesce(%s, status), note = coalesce(%s, note)
        WHERE id = %s RETURNING {columns}
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, PlaceRow.model_fields)))
    async with conn.cursor(row_factory=class_row(PlaceRow)) as cursor:
        await cursor.execute(query, (status, note, place_pk))
        return await cursor.fetchone()


async def update_statuses(conn: Conn, place_pks: list[int], status: PlaceStatus) -> list[PlaceRow]:
    """Set the status of many places in one statement; ids with no place are ignored."""
    query = sql.SQL("""
        UPDATE places SET status = %s WHERE id = ANY(%s) RETURNING {columns}
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, PlaceRow.model_fields)))
    async with conn.cursor(row_factory=class_row(PlaceRow)) as cursor:
        await cursor.execute(query, (status, place_pks))
        return sorted(await cursor.fetchall(), key=lambda place: place.id)


class Center(BaseModel):
    lat: float
    lng: float


class LeadCounts(BaseModel):
    none: int = Field(default=0, description="Leads with no website")
    social_only: int = Field(default=0, description="Leads with only social profiles")
    won: int = Field(default=0, description="Leads marked won")


class RunSummary(BaseModel):
    leads: int = 0
    new_leads: int = 0
    counts: LeadCounts = Field(default_factory=LeadCounts)
    center: Center | None = None


async def lead_counts(conn: Conn, run_ids: list[UUID]) -> dict[UUID, RunSummary]:
    """Counts and centre per run, for the run history; runs without leads are absent."""
    # shortcut: the centre is a plain mean, wrong for runs that straddle the antimeridian;
    # use a circular mean of longitudes if siteless is used around Fiji or the Aleutians.
    cursor = await conn.execute(
        """
        SELECT rp.run_id, count(*), count(*) FILTER (WHERE rp.is_new),
               count(*) FILTER (WHERE p.presence = 'none'),
               count(*) FILTER (WHERE p.presence = 'social_only'),
               count(*) FILTER (WHERE p.status = 'won'),
               avg(p.lat) FILTER (WHERE p.lat IS NOT NULL AND p.lng IS NOT NULL),
               avg(p.lng) FILTER (WHERE p.lat IS NOT NULL AND p.lng IS NOT NULL)
        FROM run_places rp JOIN places p ON p.id = rp.place_id
        WHERE rp.run_id = ANY(%s) GROUP BY rp.run_id
        """,
        (run_ids,),
    )
    return {
        run_id: RunSummary(
            leads=leads,
            new_leads=new,
            counts=LeadCounts(none=none, social_only=social_only, won=won),
            center=None if lat is None else Center(lat=lat, lng=lng),
        )
        for run_id, leads, new, none, social_only, won, lat, lng in await cursor.fetchall()
    }
