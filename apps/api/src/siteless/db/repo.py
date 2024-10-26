"""Lead storage with dedupe: the same business found twice is stored once."""

from collections.abc import Sequence
from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb
from pydantic import BaseModel

from siteless.db.pool import Conn
from siteless.models import Lead

SIMILARITY_THRESHOLD = 0.75

# Fields refreshed from the latest sighting; values it lacks keep what an earlier one found.
# OpenStreetMap has no reviews, so its sightings keep the ones Google listed.
REFRESH = """
    place_id = coalesce(places.place_id, %(place_id)s), cid = coalesce(places.cid, %(cid)s),
    name = %(name)s, address = %(address)s, city = %(city)s, region = %(region)s,
    country = %(country)s,
    lat = coalesce(%(lat)s, places.lat), lng = coalesce(%(lng)s, places.lng),
    phone = coalesce(%(phone)s, places.phone),
    phone_e164 = coalesce(%(phone_e164)s, places.phone_e164),
    website = coalesce(%(website)s, places.website), types = %(types)s,
    presence = %(presence)s, signals = %(signals)s,
    category = %(category)s,
    rating = CASE WHEN %(source)s = 'osm' THEN places.rating ELSE %(rating)s END,
    review_count = CASE WHEN %(source)s = 'osm' THEN places.review_count
        ELSE %(review_count)s END,
    source = %(source)s,
    score = %(score)s, reasons = %(reasons)s,
    thumbnail_url = coalesce(%(thumbnail_url)s, places.thumbnail_url),
    opening_hours = coalesce(%(opening_hours)s, places.opening_hours),
    price_level = coalesce(%(price_level)s, places.price_level),
    description = coalesce(%(description)s, places.description),
    last_seen_at = now()
"""

UPDATE_PLACE = f"UPDATE places SET {REFRESH} WHERE id = %(id)s"  # noqa: S608 (constant)

INSERT_PLACE = f"""
INSERT INTO places (place_id, cid, name, address, city, region, country, lat, lng, phone,
    phone_e164, website, types, presence, signals, category, rating, review_count, score, reasons,
    thumbnail_url, opening_hours, price_level, description, source)
VALUES (%(place_id)s, %(cid)s, %(name)s, %(address)s, %(city)s, %(region)s, %(country)s,
    %(lat)s, %(lng)s, %(phone)s, %(phone_e164)s, %(website)s, %(types)s, %(presence)s,
    %(signals)s, %(category)s, %(rating)s, %(review_count)s, %(score)s, %(reasons)s,
    %(thumbnail_url)s, %(opening_hours)s, %(price_level)s, %(description)s,
    %(source)s)
ON CONFLICT (place_id) DO UPDATE SET {REFRESH}
RETURNING id, xmax = 0 AS inserted
"""  # noqa: S608 (constant)

# Two different non-null ids from one source are two places, so the fallbacks only match rows
# whose ids are unknown, equal, or from the other source (a Google id and an OSM id say nothing
# about each other).
SAME_OR_UNKNOWN_IDS = """
    (place_id IS NULL OR %(place_id)s::text IS NULL OR place_id = %(place_id)s
        OR (place_id LIKE 'osm:%%') <> (%(place_id)s::text LIKE 'osm:%%'))
    AND (cid IS NULL OR %(cid)s::text IS NULL OR cid = %(cid)s)
"""

# Tried in order: Google's own ids (place_id first), then the phone number, then a similar name
# at the same address. The name is scored on its own so a shared mall address cannot carry it.
MATCHERS = (
    f"""
    SELECT id FROM places
    WHERE place_id = %(place_id)s OR (cid = %(cid)s AND {SAME_OR_UNKNOWN_IDS})
    ORDER BY place_id = %(place_id)s DESC NULLS LAST, id
    LIMIT 1
    """,  # noqa: S608 (constant)
    f"""
    SELECT id FROM places
    WHERE country = %(country)s AND lower(city) = lower(%(city)s) AND region = %(region)s
      AND phone_e164 = %(phone_e164)s AND {SAME_OR_UNKNOWN_IDS}
    ORDER BY id
    LIMIT 1
    """,  # noqa: S608 (constant)
    f"""
    SELECT id FROM places
    WHERE country = %(country)s AND lower(city) = lower(%(city)s) AND region = %(region)s
      AND address_key = lower(%(address)s) AND {SAME_OR_UNKNOWN_IDS}
      AND similarity(name_key, lower(%(name)s)) >= %(threshold)s
    ORDER BY similarity(name_key, lower(%(name)s)) DESC, id
    LIMIT 1
    """,  # noqa: S608 (constant)
)


class UpsertResult(BaseModel):
    new: int
    merged: int


def lead_params(lead: Lead) -> dict[str, Any]:
    place = lead.place
    return {
        "place_id": place.place_id,
        "cid": place.cid,
        "name": place.name,
        "address": place.address,
        "city": place.source_query.city,
        "region": place.source_query.region,
        "country": place.source_query.country,
        "lat": place.latitude,
        "lng": place.longitude,
        "phone": place.phone,
        "phone_e164": lead.phone.e164,
        "website": lead.website,
        "types": list(place.types),
        "presence": lead.presence.label.value,
        "signals": list(lead.presence.signals),
        "category": lead.category,
        "rating": place.rating,
        "review_count": place.review_count,
        "score": lead.score.score,
        "reasons": list(lead.score.reasons),
        "source": place.source,
        "thumbnail_url": place.thumbnail_url,
        "opening_hours": None if place.opening_hours is None else Jsonb(place.opening_hours),
        "price_level": place.price_level,
        "description": place.description,
        "threshold": SIMILARITY_THRESHOLD,
    }


async def find_match(conn: Conn, params: dict[str, Any]) -> int | None:
    # shortcut: two workers inserting the same business at once can both miss here and store it
    # twice (id-less rows, or rows sharing only a cid, which has no unique constraint); add an
    # advisory lock per city if parallel runs overlap in practice.
    for matcher in MATCHERS:
        cursor = await conn.execute(matcher, params)
        row = await cursor.fetchone()
        if row is not None:
            place_id: int = row[0]
            return place_id
    return None


async def store_place(conn: Conn, params: dict[str, Any]) -> tuple[int, bool]:
    """Merge into a matching place or insert one; returns (places.id, inserted)."""
    match = await find_match(conn, params)
    if match is not None:
        await conn.execute(UPDATE_PLACE, {**params, "id": match})
        return match, False
    cursor = await conn.execute(INSERT_PLACE, params)
    row = await cursor.fetchone()
    assert row is not None
    return row[0], row[1]


async def upsert_leads(conn: Conn, run_id: UUID, leads: Sequence[Lead]) -> UpsertResult:
    """Store leads for a run; a place is new only the first time any run sees it."""
    new = 0
    async with conn.transaction():
        for lead in leads:
            place_id, inserted = await store_place(conn, lead_params(lead))
            new += inserted
            await conn.execute(
                """
                INSERT INTO run_places (run_id, place_id, is_new, score, reasons)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT (run_id, place_id) DO UPDATE
                    SET score = excluded.score, reasons = excluded.reasons
                """,
                (run_id, place_id, inserted, lead.score.score, list(lead.score.reasons)),
            )
    return UpsertResult(new=new, merged=len(leads) - new)
