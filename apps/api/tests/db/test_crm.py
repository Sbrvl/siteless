"""The CRM holds only the places the user added: explicitly, or by working them (D26)."""

from typing import Any

import httpx2
import pytest
from factories import make_lead, seed
from psycopg import AsyncConnection
from test_migrate import migrate_up_to

from siteless.db.migrate import migration_files
from siteless.db.pool import Conn
from siteless.models import Presence


@pytest.fixture
async def places(conn: Conn) -> list[int]:
    return await seed(
        conn,
        make_lead("Plomberie Une", score=90),
        make_lead("Plomberie Deux", score=60),
        make_lead("Site Complet", presence=Presence.HAS_SITE),
    )


async def leads(client: httpx2.AsyncClient) -> list[dict[str, Any]]:
    response = await client.get("/crm/leads")
    assert response.status_code == 200, response.text
    body: list[dict[str, Any]] = response.json()
    return body


async def names(client: httpx2.AsyncClient) -> list[str]:
    return sorted(lead["name"] for lead in await leads(client))


async def board_names(client: httpx2.AsyncClient, **params: str) -> list[str]:
    board = (await client.get("/pipeline", params=params)).json()
    return sorted(card["name"] for column in board["columns"] for card in column["cards"])


async def test_a_place_a_run_found_is_not_in_the_crm(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    assert await leads(client) == []
    assert await board_names(client) == []
    place = (await client.get(f"/places/{places[0]}")).json()
    assert place["crm_added_at"] is None


async def test_add_to_crm_puts_the_place_on_the_board_and_in_the_leads(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    added = await client.patch(f"/places/{places[2]}", json={"in_crm": True})
    assert added.status_code == 200, added.text
    assert added.json()["crm_added_at"] is not None
    assert await names(client) == ["Site Complet"]
    assert await board_names(client, presence="any") == ["Site Complet"]


async def test_working_a_place_adds_it(client: httpx2.AsyncClient, places: list[int]) -> None:
    first, second, third = places
    await client.patch(f"/places/{first}", json={"status": "new"})
    await client.patch(f"/places/{second}", json={"note": "Rappeler lundi"})
    made = await client.post("/lists", json={"name": "A appeler"})
    await client.post(f"/lists/{made.json()['id']}/places", json={"ids": [third]})
    assert await names(client) == ["Plomberie Deux", "Plomberie Une", "Site Complet"]


async def test_a_logged_call_adds_the_place(client: httpx2.AsyncClient, places: list[int]) -> None:
    call = {"kind": "call", "outcome": "no_answer", "note": ""}
    assert (await client.post(f"/places/{places[0]}/activity", json=call)).status_code == 201
    assert await names(client) == ["Plomberie Une"]


async def test_bulk_add_and_remove(client: httpx2.AsyncClient, places: list[int]) -> None:
    added = await client.patch("/places", json={"ids": places[:2], "in_crm": True})
    assert added.status_code == 200, added.text
    assert await names(client) == ["Plomberie Deux", "Plomberie Une"]
    removed = await client.patch(f"/places/{places[0]}", json={"in_crm": False})
    assert removed.json()["crm_added_at"] is None
    assert await names(client) == ["Plomberie Deux"]
    assert await board_names(client) == ["Plomberie Deux"]


async def test_removing_cannot_be_combined_with_a_change(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    both = await client.patch(f"/places/{places[0]}", json={"in_crm": False, "note": "x"})
    assert both.status_code == 422
    assert "on its own" in both.text


async def test_a_lead_has_its_lists_and_last_activity(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    made = (await client.post("/lists", json={"name": "Laval"})).json()
    await client.post(f"/lists/{made['id']}/places", json={"ids": [places[0]]})
    [lead] = await leads(client)
    assert lead["list_ids"] == [made["id"]]
    assert lead["last_activity_at"] is not None
    await client.patch(f"/places/{places[1]}", json={"in_crm": True})
    quiet = next(each for each in await leads(client) if each["id"] == places[1])
    assert quiet["list_ids"] == []
    assert quiet["last_activity_at"] is None


async def test_follow_ups_leave_out_places_removed_from_the_crm(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    await client.patch(f"/places/{places[0]}", json={"follow_up_at": "2026-12-21"})
    due = {"due": "today", "today": "2026-12-21"}
    assert (await client.get("/follow-ups", params=due)).json()["count"] == 1
    await client.patch(f"/places/{places[0]}", json={"in_crm": False})
    assert (await client.get("/follow-ups", params=due)).json()["count"] == 0


async def test_every_place_on_request(client: httpx2.AsyncClient, places: list[int]) -> None:
    every = await board_names(client, crm="false", presence="any")
    assert every == ["Plomberie Deux", "Plomberie Une", "Site Complet"]


async def test_places_worked_before_the_crm_existed_are_in_it(conninfo: str) -> None:
    async with await AsyncConnection.connect(conninfo, autocommit=True) as connection:
        await migrate_up_to(connection, "0009_gazetteer.sql")
        worked, listed, _ = await seed(
            connection,
            make_lead("Plomberie Une"),
            make_lead("Plomberie Deux"),
            make_lead("Plomberie Trois"),
        )
        await connection.execute("UPDATE places SET status = 'contacted' WHERE id = %s", (worked,))
        await connection.execute(
            "WITH made AS (INSERT INTO lists (name) VALUES ('Laval') RETURNING id)"
            " INSERT INTO list_places (list_id, place_id) SELECT id, %s FROM made",
            (listed,),
        )
        for migration in migration_files():
            if migration.name > "0009_gazetteer.sql":
                await connection.execute(migration.read_bytes())
        cursor = await connection.execute(
            "SELECT id FROM places WHERE crm_added_at IS NOT NULL ORDER BY id"
        )
        assert [row[0] for row in await cursor.fetchall()] == sorted([worked, listed])


async def test_leaving_a_list_does_not_put_a_removed_place_back(
    client: httpx2.AsyncClient, places: list[int]
) -> None:
    first, second, _ = places
    made = (await client.post("/lists", json={"name": "Laval"})).json()
    await client.post(f"/lists/{made['id']}/places", json={"ids": [first, second]})
    await client.patch("/places", json={"ids": [first, second], "in_crm": False})
    taken_off = await client.post(f"/lists/{made['id']}/places/remove", json={"ids": [first]})
    assert taken_off.status_code == 200, taken_off.text
    assert (await client.delete(f"/lists/{made['id']}")).status_code == 204
    assert await leads(client) == []
