"""Pitches in Postgres: the facts a pitch is drafted from, and the latest pitch per channel."""

from datetime import datetime
from typing import Any

from psycopg.rows import dict_row
from pydantic import Field

from siteless.db import activity
from siteless.db.activity import PitchDetail
from siteless.db.pool import Conn
from siteless.pitch.facts import Channel, Pitch, PitchFacts


class StoredPitch(Pitch):
    place_id: int
    created_at: datetime = Field(description="When this draft was made; a new one replaces it")


class PlaceFacts(PitchFacts):
    plan_language: str | None = Field(
        description="First language of the plan of the latest run that found the place"
    )


# shortcut: every stored place came from Serper until places.source exists (the OpenStreetMap
# source adds it); select it here then.
_FACTS = """
    SELECT p.name, p.category, p.city, p.country, p.rating, p.review_count, p.presence,
           p.signals, 'serper' AS source,
           (SELECT r.plan -> 'sub_niches' -> 0 ->> 'language'
            FROM run_places rp JOIN runs r ON r.id = rp.run_id
            WHERE rp.place_id = p.id
            ORDER BY r.created_at DESC, r.id DESC LIMIT 1) AS plan_language
    FROM places p WHERE p.id = %s
"""

_COLUMNS = """place_id, channel, language, subject, body, talking_points, drafter, notes,
    input_tokens, output_tokens, created_at"""


async def place_facts(conn: Conn, place_pk: int) -> PlaceFacts | None:
    """What a pitch may say about the place; None when there is no such place."""
    async with conn.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(_FACTS, (place_pk,))
        row = await cursor.fetchone()
    return None if row is None else PlaceFacts.model_validate(row)


async def save_pitch(conn: Conn, place_pk: int, pitch: Pitch) -> StoredPitch:
    """Replace the place's pitch for the channel and log it, in one transaction."""
    query = f"""
        INSERT INTO pitches ({_COLUMNS})
        VALUES (%(place_id)s, %(channel)s, %(language)s, %(subject)s, %(body)s,
                %(talking_points)s, %(drafter)s, %(notes)s, %(input_tokens)s,
                %(output_tokens)s, now())
        ON CONFLICT (place_id, channel) DO UPDATE SET
            language = excluded.language, subject = excluded.subject, body = excluded.body,
            talking_points = excluded.talking_points, drafter = excluded.drafter,
            notes = excluded.notes, input_tokens = excluded.input_tokens,
            output_tokens = excluded.output_tokens, created_at = excluded.created_at
        RETURNING {_COLUMNS}
    """  # noqa: S608 (only the fixed column list is interpolated)
    values = {**pitch.model_dump(exclude={"usage"}), **pitch.usage.model_dump()}
    async with conn.transaction():
        async with conn.cursor(row_factory=dict_row) as cursor:
            await cursor.execute(query, {**values, "place_id": place_pk})
            row = await cursor.fetchone()
        detail = PitchDetail(channel=pitch.channel, language=pitch.language, drafter=pitch.drafter)
        await activity.record(conn, [(place_pk, detail)])
    assert row is not None, "an upsert always returns its row"
    return _stored(row)


async def get_pitch(conn: Conn, place_pk: int, channel: Channel) -> StoredPitch | None:
    query = f"SELECT {_COLUMNS} FROM pitches WHERE place_id = %s AND channel = %s"  # noqa: S608
    async with conn.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(query, (place_pk, channel))
        row = await cursor.fetchone()
    return None if row is None else _stored(row)


def _stored(row: dict[str, Any]) -> StoredPitch:
    usage = {"input_tokens": row["input_tokens"], "output_tokens": row["output_tokens"]}
    return StoredPitch.model_validate({**row, "usage": usage})
