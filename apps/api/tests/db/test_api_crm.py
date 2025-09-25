"""The CRM routes over HTTP: statuses and follow-ups, activity, pipeline, follow-ups and lists."""

import csv
import io
from typing import Any

import httpx2
import pytest
from factories import make_lead, seed

from siteless.db.pool import Conn
from siteless.models import Presence
from siteless.runner import RunDeps
from siteless.worker import work_once

TODAY = "2026-12-21"


@pytest.fixture
async def places(conn: Conn) -> list[int]:
    ids = await seed(
        conn,
        make_lead("Plomberie Une", score=90, phone="+14505550101"),
        make_lead("Plomberie Deux", score=60),
        make_lead("=Toiture Trois", score=30, presence=Presence.SOCIAL_ONLY),
        make_lead("Site Complet", presence=Presence.HAS_SITE),
    )
    # The user added them all; the board and its exports show only places in the CRM (D26).
    await conn.execute("UPDATE places SET crm_added_at = now()")
    return ids


async def patch(client: httpx2.AsyncClient, place: int, **body: Any) -> dict[str, Any]:
    response = await client.patch(f"/places/{place}", json=body)
    assert response.status_code == 200, response.text
    result: dict[str, Any] = response.json()
    return result


def rows(body: bytes) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(body.decode("utf-8-sig"))))


async def test_patch_sets_and_clears_a_follow_up(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    place = places[0]
    assert (await patch(client, place, follow_up_at=TODAY))["follow_up_at"] == TODAY
    assert (await patch(client, place, note="Rappeler"))["follow_up_at"] == TODAY
    assert (await patch(client, place, follow_up_at=None))["follow_up_at"] is None
    bad = await client.patch(f"/places/{place}", json={"follow_up_at": "next tuesday"})
    assert bad.status_code == 422


async def test_skipped_is_read_as_lost_and_never_returned(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    assert (await patch(client, places[0], status="skipped"))["status"] == "lost"
    assert (await patch(client, places[1], status="meeting"))["status"] == "meeting"
    exported = await client.get("/pipeline/export", params={"status": "skipped"})
    assert [row["name"] for row in rows(exported.content)] == ["Plomberie Une"]
    column = await client.get("/pipeline/columns/skipped")
    assert column.json()["status"] == "lost"


async def test_openapi_marks_skipped_as_deprecated(client: httpx2.AsyncClient) -> None:
    schema = (await client.get("/openapi.json")).json()
    status = schema["components"]["schemas"]["PlaceUpdate"]["properties"]["status"]
    [skipped] = [option for option in status["anyOf"] if option.get("const") == "skipped"]
    assert skipped["deprecated"] is True
    statuses = schema["components"]["schemas"]["PlaceStatus"]["enum"]
    assert statuses == ["new", "contacted", "meeting", "won", "lost"]


async def test_bulk_patch_sets_a_follow_up_and_needs_a_change(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    response = await client.patch("/places", json={"ids": places[:2], "follow_up_at": TODAY})
    assert {place["follow_up_at"] for place in response.json()} == {TODAY}
    assert {place["status"] for place in response.json()} == {"new"}
    nothing = await client.patch("/places", json={"ids": places[:2]})
    assert nothing.status_code == 422
    assert "Send a status, a follow_up_at or in_crm" in nothing.text


async def test_activity_lists_changes_and_logged_calls_newest_first(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    place = places[0]
    await patch(client, place, status="contacted", note="Parlé à la réception")
    call = {"kind": "call", "outcome": "voicemail", "note": "Laissé un message"}
    logged = await client.post(f"/places/{place}/activity", json=call)
    assert logged.status_code == 201, logged.text
    assert logged.json()["detail"] == {"outcome": "voicemail", "note": "Laissé un message"}
    page = (await client.get(f"/places/{place}/activity", params={"limit": 2})).json()
    assert page["items"][0]["kind"] == "call"
    assert len(page["items"]) == 2
    rest = await client.get(f"/places/{place}/activity", params={"cursor": page["next_cursor"]})
    kinds = [entry["kind"] for entry in page["items"] + rest.json()["items"]]
    assert sorted(kinds) == ["call", "note", "status"]
    status = next(e for e in page["items"] + rest.json()["items"] if e["kind"] == "status")
    assert status["detail"] == {"previous": "new", "status": "contacted"}


@pytest.mark.parametrize(
    "body",
    [
        {"kind": "call", "outcome": "hung_up"},
        {"kind": "note", "outcome": "talked"},
        {"outcome": "talked"},
        {"kind": "call", "outcome": "talked", "note": "x" * 2001},
    ],
)
async def test_a_bad_call_log_is_rejected(
    client: httpx2.AsyncClient, places: list[int], body: dict[str, Any]
) -> None:
    assert (await client.post(f"/places/{places[0]}/activity", json=body)).status_code == 422


async def test_activity_of_an_unknown_place_is_404(client: httpx2.AsyncClient) -> None:
    assert (await client.get("/places/999999/activity")).status_code == 404
    call = {"kind": "call", "outcome": "talked"}
    assert (await client.post("/places/999999/activity", json=call)).status_code == 404


async def test_the_pipeline_board_and_its_column_pages(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    await patch(client, places[1], status="won")
    board = (await client.get("/pipeline", params={"limit": 1})).json()
    columns = {column["status"]: column for column in board["columns"]}
    assert list(columns) == ["new", "contacted", "meeting", "won", "lost"]
    assert (columns["new"]["count"], columns["won"]["count"]) == (2, 1)
    assert [card["name"] for card in columns["new"]["cards"]] == ["Plomberie Une"]
    cursor = columns["new"]["next_cursor"]
    more = await client.get("/pipeline/columns/new", params={"cursor": cursor, "limit": 1})
    assert [card["name"] for card in more.json()["cards"]] == ["=Toiture Trois"]
    assert more.json()["next_cursor"] is None
    everything = (await client.get("/pipeline", params={"presence": "any"})).json()
    assert everything["columns"][0]["count"] == 3
    bad = await client.get("/pipeline/columns/new", params={"cursor": "garbage"})
    assert bad.status_code == 422
    assert "cursor" in bad.json()["detail"]


async def test_follow_ups_use_the_callers_date(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    await patch(client, places[0], follow_up_at=TODAY)
    await patch(client, places[1], follow_up_at="2026-12-20")
    today = (await client.get("/follow-ups", params={"due": "today", "today": TODAY})).json()
    assert ([p["name"] for p in today["places"]], today["count"]) == (["Plomberie Une"], 1)
    later = await client.get("/follow-ups", params={"due": "overdue", "today": "2026-12-22"})
    assert [p["name"] for p in later.json()["places"]] == ["Plomberie Deux", "Plomberie Une"]
    assert (await client.get("/follow-ups", params={"due": "today"})).status_code == 422
    month = await client.get("/follow-ups", params={"due": "month", "today": TODAY})
    assert month.status_code == 422


async def test_list_lifecycle(client: httpx2.AsyncClient, places: list[int]) -> None:
    created = await client.post("/lists", json={"name": "  Laval plumbers  "})
    assert created.status_code == 201, created.text
    list_id = created.json()["id"]
    assert created.json()["name"] == "Laval plumbers"
    added = await client.post(f"/lists/{list_id}/places", json={"ids": places[:2]})
    assert (added.json()["changed"], added.json()["list"]["place_count"]) == (places[:2], 2)
    removed = await client.post(f"/lists/{list_id}/places/remove", json={"ids": [places[0]]})
    assert removed.json()["changed"] == [places[0]]
    renamed = await client.patch(f"/lists/{list_id}", json={"name": "To call"})
    assert renamed.json()["name"] == "To call"
    assert [found["name"] for found in (await client.get("/lists")).json()] == ["To call"]
    assert (await client.get(f"/lists/{list_id}")).json()["place_count"] == 1
    assert (await client.delete(f"/lists/{list_id}")).status_code == 204
    assert (await client.get(f"/lists/{list_id}")).status_code == 404


@pytest.mark.parametrize("name", ["", "   ", "x" * 81])
async def test_list_names_must_be_1_to_80_characters(client: httpx2.AsyncClient, name: str) -> None:
    assert (await client.post("/lists", json={"name": name})).status_code == 422


async def test_a_list_name_clash_in_any_case_is_a_conflict(client: httpx2.AsyncClient) -> None:
    await client.post("/lists", json={"name": "Won 2026"})
    clash = await client.post("/lists", json={"name": "WON 2026"})
    assert clash.status_code == 409
    assert '"WON 2026" already exists' in clash.json()["detail"]
    other = (await client.post("/lists", json={"name": "Other"})).json()
    assert (
        await client.patch(f"/lists/{other['id']}", json={"name": "won 2026"})
    ).status_code == 409


async def test_list_errors_name_what_is_wrong(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    list_id = (await client.post("/lists", json={"name": "To call"})).json()["id"]
    unknown = await client.post(f"/lists/{list_id}/places", json={"ids": [places[0], 999999]})
    assert unknown.status_code == 422
    assert unknown.json()["detail"] == "No place with id 999999"
    assert (await client.post(f"/lists/{list_id}/places", json={"ids": []})).status_code == 422
    too_many = {"ids": list(range(1, 502))}
    assert (await client.post(f"/lists/{list_id}/places", json=too_many)).status_code == 422
    missing = await client.post("/lists/999999/places", json={"ids": [places[0]]})
    assert (missing.status_code, missing.json()["detail"]) == (404, "No list 999999")
    assert (await client.post("/lists/999999/places/remove", json={"ids": [1]})).status_code == 404
    assert (await client.patch("/lists/999999", json={"name": "x"})).status_code == 404
    assert (await client.delete("/lists/999999")).status_code == 404
    assert (await client.get("/lists/999999/export")).status_code == 404


async def test_list_export_carries_status_follow_up_and_escapes_formulas(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    list_id = (await client.post("/lists", json={"name": "To call"})).json()["id"]
    await client.post(f"/lists/{list_id}/places", json={"ids": [places[2], places[3]]})
    await patch(client, places[2], status="meeting", follow_up_at=TODAY)
    export = await client.get(f"/lists/{list_id}/export")
    assert export.content.startswith(b"\xef\xbb\xbf")
    assert 'filename="siteless-list-' in export.headers["content-disposition"]
    exported = {row["name"]: row for row in rows(export.content)}
    assert set(exported) == {"'=Toiture Trois", "Site Complet"}
    assert (exported["'=Toiture Trois"]["status"], exported["'=Toiture Trois"]["follow_up_at"]) == (
        "meeting",
        TODAY,
    )
    hubspot = await client.get(f"/lists/{list_id}/export", params={"format": "hubspot"})
    assert "Company name" in hubspot.text
    as_json = await client.get(f"/lists/{list_id}/export", params={"format": "json"})
    assert {place["name"] for place in as_json.json()} == {"=Toiture Trois", "Site Complet"}


async def test_pipeline_export_by_status_and_filters(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    await patch(client, places[0], status="won")
    won = await client.get("/pipeline/export", params={"status": "won", "format": "json"})
    assert [place["id"] for place in won.json()] == [places[0]]
    assert 'filename="siteless-pipeline-won.json"' in won.headers["content-disposition"]
    every = await client.get("/pipeline/export", params={"q": "plomberie"})
    assert [row["name"] for row in rows(every.content)] == ["Plomberie Deux", "Plomberie Une"]
    assert [row["status"] for row in rows(every.content)] == ["new", "won"]


async def test_pipeline_export_can_be_limited_to_selected_places(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    picked = await client.get("/pipeline/export", params={"ids": f"{places[1]}", "presence": "any"})
    assert [row["name"] for row in rows(picked.content)] == ["Plomberie Deux"]


async def test_pipeline_export_posts_a_selection_past_the_url_and_id_caps(
    client: httpx2.AsyncClient, conn: Conn
) -> None:
    ids = await seed(conn, *(make_lead(f"Plomberie {n:03}") for n in range(600)))
    await conn.execute("UPDATE places SET crm_added_at = now()")
    picked = ids[:550]  # more than the 500-id cap, and too long for a GET's URL
    exported = await client.post(
        "/pipeline/export", params={"format": "json"}, json={"ids": picked}
    )
    assert exported.status_code == 200, exported.text
    assert sorted(place["id"] for place in exported.json()) == sorted(picked)
    assert 'filename="siteless-pipeline-selection.json"' in exported.headers["content-disposition"]
    empty = await client.post("/pipeline/export", json={"ids": []})
    assert empty.status_code == 422


async def test_posted_selection_keeps_to_the_crm_in_board_order(
    client: httpx2.AsyncClient, places: list[int], conn: Conn
) -> None:
    await patch(client, places[1], status="meeting")
    await conn.execute("UPDATE places SET crm_added_at = NULL WHERE id = %s", (places[0],))
    picked = [places[1], places[0], places[2]]
    exported = await client.post(
        "/pipeline/export", params={"format": "json"}, json={"ids": picked}
    )
    # places[0] is not in the CRM; New comes before Meeting on the board.
    assert [place["id"] for place in exported.json()] == [places[2], places[1]]


async def test_posted_selection_with_crm_false_exports_places_outside_the_crm(
    client: httpx2.AsyncClient, places: list[int], conn: Conn
) -> None:
    # Find's bulk bar exports "Your places" the user picked, in the CRM or not (D26).
    await conn.execute("UPDATE places SET crm_added_at = NULL WHERE id = %s", (places[0],))
    exported = await client.post(
        "/pipeline/export",
        params={"format": "json"},
        json={"ids": [places[0], places[3]], "crm": False},
    )
    assert [place["id"] for place in exported.json()] == [places[0], places[3]]


async def test_run_exports_carry_follow_up_at(client: httpx2.AsyncClient, worker: RunDeps) -> None:
    plan = (await client.post("/plans", json={"niche": "plumber", "region": "Montreal"})).json()
    run = (await client.post("/runs", json={"plan_id": plan["id"]})).json()
    assert await work_once(worker)
    lead = (await client.get(f"/runs/{run['id']}/leads")).json()[0]
    await patch(client, lead["id"], follow_up_at=TODAY, status="meeting")
    export = await client.get(f"/runs/{run['id']}/export", params={"ids": lead["id"]})
    [row] = rows(export.content)
    assert (row["status"], row["follow_up_at"]) == ("meeting", TODAY)


async def test_cors_allows_deleting_lists(client: httpx2.AsyncClient) -> None:
    preflight = await client.options(
        "/lists/1",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "DELETE"},
    )
    assert "DELETE" in preflight.headers["access-control-allow-methods"]


@pytest.mark.parametrize("today", ["0", "1766102400", "2026-02-30", "2026-1-5", "21/12/2026"])
async def test_follow_ups_need_today_as_a_real_yyyy_mm_dd_date(
    client: httpx2.AsyncClient, today: str
) -> None:
    response = await client.get("/follow-ups", params={"due": "today", "today": today})
    assert response.status_code == 422, response.text


async def test_list_export_keeps_members_taken_out_of_the_crm(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    list_id = (await client.post("/lists", json={"name": "Laval"})).json()["id"]
    await client.post(f"/lists/{list_id}/places", json={"ids": places[:2]})
    await patch(client, places[0], in_crm=False)
    export = await client.get(f"/lists/{list_id}/export", params={"format": "json"})
    assert {place["name"] for place in export.json()} == {"Plomberie Une", "Plomberie Deux"}
