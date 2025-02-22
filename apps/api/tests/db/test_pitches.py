"""Pitches over HTTP and in Postgres: drafted from the facts, stored per channel, logged."""

from typing import Any

import httpx2
import pytest
from factories import make_lead

from siteless.db import pitches
from siteless.db.pool import Conn
from siteless.db.queue import enqueue_run
from siteless.db.repo import upsert_leads
from siteless.models import Lead, Presence


async def seed_with_plan(conn: Conn, lead: Lead, *languages: str) -> int:
    """Store the lead from one run per language, oldest first; returns its place id."""
    for language in languages or (None,):
        plan = {"sub_niches": [{"text": "plombier", "language": language}]} if language else {}
        run_id = await enqueue_run(conn, "plombier", "Laval", "CA", plan, {})
        await upsert_leads(conn, run_id, [lead])
    cursor = await conn.execute("SELECT id FROM places WHERE place_id = %s", (lead.place.place_id,))
    row = await cursor.fetchone()
    assert row is not None
    return int(row[0])


@pytest.fixture
async def place(conn: Conn) -> int:
    return await seed_with_plan(conn, make_lead("Plomberie Laurier"), "en", "fr")


async def post(client: httpx2.AsyncClient, place: int, **body: Any) -> dict[str, Any]:
    response = await client.post(f"/places/{place}/pitch", json=body)
    assert response.status_code == 200, response.text
    result: dict[str, Any] = response.json()
    return result


async def test_the_facts_come_from_the_place_and_its_latest_run(conn: Conn, place: int) -> None:
    facts = await pitches.place_facts(conn, place)
    assert facts is not None
    assert (facts.name, facts.city, facts.category) == ("Plomberie Laurier", "Laval", "plumber")
    assert (facts.rating, facts.review_count, facts.presence) == (4.5, 12, Presence.NONE)
    assert facts.plan_language == "fr"
    await conn.execute("UPDATE places SET source = 'osm' WHERE id = %s", (place,))
    found_on_osm = await pitches.place_facts(conn, place)
    assert found_on_osm is not None
    assert (facts.source, found_on_osm.source) == ("serper", "osm")
    assert await pitches.place_facts(conn, 10**9) is None


async def test_a_pitch_defaults_to_the_language_of_the_latest_plan(
    client: httpx2.AsyncClient, place: int
) -> None:
    pitch = await post(client, place, channel="email")
    assert pitch["place_id"] == place
    assert pitch["language"] == "fr"
    assert pitch["drafter"] == "template"
    assert pitch["subject"] == "Un site web pour Plomberie Laurier"
    assert "« plombier Laval »" in pitch["body"]
    assert pitch["notes"] == []
    assert pitch["usage"] == {"input_tokens": 0, "output_tokens": 0}


async def test_the_latest_pitch_per_channel_is_kept_and_each_draft_is_logged(
    client: httpx2.AsyncClient, place: int
) -> None:
    await post(client, place, channel="email", language="de")
    call = await post(client, place, channel="call", language="it")
    latest = await post(client, place, channel="email", language="es")
    email = (await client.get(f"/places/{place}/pitch", params={"channel": "email"})).json()
    assert email == latest
    assert email["language"] == "es"
    stored_call = (await client.get(f"/places/{place}/pitch", params={"channel": "call"})).json()
    assert stored_call == call
    assert len(stored_call["talking_points"]) == 3
    activity = (await client.get(f"/places/{place}/activity")).json()["items"]
    assert [(item["kind"], item["detail"]) for item in activity] == [
        ("pitch", {"channel": "email", "language": "es", "drafter": "template"}),
        ("pitch", {"channel": "call", "language": "it", "drafter": "template"}),
        ("pitch", {"channel": "email", "language": "de", "drafter": "template"}),
    ]


async def test_an_unsupported_language_gets_english_with_a_note(
    client: httpx2.AsyncClient, place: int
) -> None:
    pitch = await post(client, place, channel="call", language="ja")
    assert pitch["language"] == "en"
    assert "'ja'" in pitch["notes"][0]
    bad = await client.post(f"/places/{place}/pitch", json={"channel": "call", "language": "J"})
    assert bad.status_code == 422
    bad = await client.post(f"/places/{place}/pitch", json={"channel": "sms"})
    assert bad.status_code == 422


async def test_a_place_found_by_no_planned_run_is_pitched_in_english(
    client: httpx2.AsyncClient, conn: Conn
) -> None:
    place = await seed_with_plan(conn, make_lead("Toiture Nord"))
    assert (await post(client, place, channel="email"))["language"] == "en"


async def test_missing_places_and_pitches_are_404_with_what_to_do(
    client: httpx2.AsyncClient, place: int
) -> None:
    missing = await client.post("/places/999999/pitch", json={"channel": "email"})
    assert missing.status_code == 404
    assert missing.json()["detail"] == "No place 999999"
    none_yet = await client.get(f"/places/{place}/pitch", params={"channel": "call"})
    assert none_yet.status_code == 404
    assert "POST /places/" in none_yet.json()["detail"]
    nowhere = await client.get("/places/999999/pitch", params={"channel": "call"})
    assert nowhere.json()["detail"] == "No place 999999"


async def test_a_place_with_its_own_website_is_not_pitched(
    client: httpx2.AsyncClient, conn: Conn
) -> None:
    place = await seed_with_plan(conn, make_lead("Site Complet", presence=Presence.HAS_SITE), "fr")
    refused = await client.post(f"/places/{place}/pitch", json={"channel": "email"})
    assert refused.status_code == 409
    assert "has its own website" in refused.json()["detail"]
