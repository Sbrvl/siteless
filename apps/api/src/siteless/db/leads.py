"""Reading a run's leads back, filtered and sorted, and triaging a place (decision D14)."""

from datetime import datetime
from enum import StrEnum
from typing import Literal, get_args
from uuid import UUID

import phonenumbers
from psycopg import sql
from psycopg.rows import class_row
from pydantic import BaseModel, computed_field

from siteless.db.pool import Conn
from siteless.models import Presence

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
    presence: Presence
    signals: list[str]
    category: str
    rating: float | None
    review_count: int
    score: int
    reasons: list[str]
    status: PlaceStatus
    note: str
    first_seen_at: datetime
    last_seen_at: datetime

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
) -> list[LeadRow]:
    if sort not in SORTS:
        msg = f"Cannot sort leads by {sort!r}; use one of {', '.join(sorted(SORTS))}"
        raise ValueError(msg)
    query = RUN_LEADS.format(
        columns=COLUMNS,
        field=_column(sort.lstrip("-")),
        direction=sql.SQL("DESC" if sort.startswith("-") else "ASC"),
    )
    params = {"run_id": run_id, "min_score": min_score, "presence": presence, "new_only": new_only}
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


async def lead_counts(conn: Conn, run_ids: list[UUID]) -> dict[UUID, tuple[int, int]]:
    """Leads and new leads per run, for the run history; runs without leads are absent."""
    cursor = await conn.execute(
        """
        SELECT run_id, count(*), count(*) FILTER (WHERE is_new) FROM run_places
        WHERE run_id = ANY(%s) GROUP BY run_id
        """,
        (run_ids,),
    )
    return {run_id: (leads, new) for run_id, leads, new in await cursor.fetchall()}
