"""The MCP server over a demo-mode Postgres, driven through the SDK's in-process client."""

import json
from datetime import date
from typing import Any

import httpx2
import mcp_types
import pytest
from factories import make_lead, seed
from mcp import Client
from mcp.server.mcpserver import MCPServer

from siteless import mcp_server, service
from siteless.db import lists
from siteless.db.leads import PlaceChanges, update_places
from siteless.db.pool import Conn
from siteless.db.queue import TERMINAL, append_event, claim_next_run, enqueue_run
from siteless.mcp_server import Pool, api_base_url, create_server, require_bearer
from siteless.models import PlaceStatus, Presence
from siteless.runner import RunDeps
from siteless.settings import Settings
from siteless.worker import work_once

TOKEN = "t" * 40
MISSING = "00000000-0000-0000-0000-000000000000"


@pytest.fixture
def server(conn: Conn, conninfo: str) -> MCPServer[Pool]:
    # A client is opened inside each test: its task group cannot span fixture setup and teardown.
    return create_server(Settings(database_url=conninfo, demo_mode=True))


async def call(client: Client, tool: str, **arguments: Any) -> dict[str, Any]:
    result = await client.call_tool(tool, arguments)
    assert not result.is_error, text_of(result)
    content: dict[str, Any] | None = result.structured_content
    assert content is not None
    return content


def text_of(result: mcp_types.CallToolResult) -> str:
    return "".join(
        block.text for block in result.content if isinstance(block, mcp_types.TextContent)
    )


async def plan(client: Client) -> dict[str, Any]:
    return await call(client, "plan_leads", niche="plumber", region="Montreal")


async def test_lists_the_tools_and_plan_first_guidance(server: MCPServer[Pool]) -> None:
    async with Client(server, raise_exceptions=True) as client:
        tools = {tool.name: tool for tool in (await client.list_tools()).tools}
        assert set(tools) == {
            "plan_leads",
            "find_leads",
            "get_run",
            "export_run",
            "get_pipeline",
            "add_to_list",
            "draft_pitch",
        }
        assert "plan_leads" in (tools["find_leads"].description or "")
        assert "estimate" in (tools["plan_leads"].description or "")
        assert "Only places added to the CRM" in (tools["get_pipeline"].description or "")
        find_args = tools["find_leads"].input_schema
        assert set(find_args["properties"]) == set(find_args["required"]) == {"plan_id", "max_usd"}


async def test_plan_leads_returns_a_priced_plan(server: MCPServer[Pool]) -> None:
    async with Client(server, raise_exceptions=True) as client:
        planned = await plan(client)
        assert planned["plan_id"]
        assert planned["mode"] == "demo"
        assert planned["estimate"]["queries"] == len(planned["queries"]) > 0
        assert planned["estimate"]["usd"] > 0


async def test_find_leads_refuses_a_plan_over_max_usd(server: MCPServer[Pool]) -> None:
    async with Client(server, raise_exceptions=True) as client:
        planned = await plan(client)
        result = await client.call_tool(
            "find_leads", {"plan_id": planned["plan_id"], "max_usd": planned["estimate"]["usd"] / 2}
        )
        assert result.is_error
        assert "over your limit" in text_of(result)


@pytest.mark.parametrize("max_usd", [float("nan"), float("inf"), 0.0, -1.0])
async def test_find_leads_refuses_a_limit_that_is_not_a_positive_number(
    server: MCPServer[Pool], max_usd: float
) -> None:
    async with Client(server, raise_exceptions=True) as client:
        planned = await plan(client)
        result = await client.call_tool(
            "find_leads", {"plan_id": planned["plan_id"], "max_usd": max_usd}
        )
        assert result.is_error
        assert "max_usd" in text_of(result)


async def test_find_leads_says_to_poll_until_any_terminal_status(server: MCPServer[Pool]) -> None:
    async with Client(server, raise_exceptions=True) as client:
        planned = await plan(client)
        started = await call(client, "find_leads", plan_id=planned["plan_id"], max_usd=5)
        assert all(status in started["next_step"] for status in TERMINAL)
        assert "error" in started["next_step"]


async def test_find_leads_refuses_an_unknown_plan(server: MCPServer[Pool]) -> None:
    async with Client(server, raise_exceptions=True) as client:
        result = await client.call_tool("find_leads", {"plan_id": MISSING, "max_usd": 1})
        assert result.is_error
        assert "No plan" in text_of(result)


async def test_find_get_and_export_a_demo_run(server: MCPServer[Pool], worker: RunDeps) -> None:
    async with Client(server, raise_exceptions=True) as client:
        planned = await plan(client)
        started = await call(
            client, "find_leads", plan_id=planned["plan_id"], max_usd=planned["estimate"]["usd"]
        )
        assert started["status"] == "queued"
        assert await work_once(worker)

        run = await call(client, "get_run", run_id=started["run_id"])
        assert run["status"] == "done"
        assert run["progress"]["queries_done"] == run["progress"]["queries_total"] > 0
        assert run["progress"]["leads"] >= len(run["top_leads"]) > 0
        top = run["top_leads"][0]
        assert {"name", "presence", "score", "reasons", "phone"} <= set(top)
        assert [lead["score"] for lead in run["top_leads"]] == sorted(
            (lead["score"] for lead in run["top_leads"]), reverse=True
        )

        exported = await call(client, "export_run", run_id=started["run_id"], format="json")
        rows = json.loads(exported["content"])
        assert len(rows) == run["progress"]["leads"]
        csv_export = await call(client, "export_run", run_id=started["run_id"], format="csv")
        assert csv_export["content"].splitlines()[0].lstrip("\ufeff").startswith("name,")


async def test_large_export_points_to_the_download(
    server: MCPServer[Pool], worker: RunDeps, monkeypatch: pytest.MonkeyPatch
) -> None:
    async with Client(server, raise_exceptions=True) as client:
        monkeypatch.setattr(mcp_server, "EXPORT_INLINE_MAX_CHARS", 10)
        planned = await plan(client)
        started = await call(client, "find_leads", plan_id=planned["plan_id"], max_usd=5)
        await work_once(worker)
        exported = await call(client, "export_run", run_id=started["run_id"], format="csv")
        assert exported["content"] is None
        assert exported["download_url"].endswith(f"/runs/{started['run_id']}/export?format=csv")


async def test_latest_cost_is_the_newest_cost_event(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "plumber", "QC", "CA", {}, {"queries": 3})
    assert await service.latest_cost(conn, run_id) is None
    assert await claim_next_run(conn, "w1", 60) is not None
    await append_event(conn, run_id, "w1", "cost", {"credits": 1, "done": 1})
    await append_event(conn, run_id, "w1", "cost", {"credits": 2, "done": 2})
    await append_event(conn, run_id, "w1", "lead", {"name": "Acme Plumbing"})
    assert await service.latest_cost(conn, run_id) == {"credits": 2, "done": 2}


async def test_get_run_of_an_unknown_run_is_an_error(server: MCPServer[Pool]) -> None:
    async with Client(server, raise_exceptions=True) as client:
        result = await client.call_tool("get_run", {"run_id": MISSING})
        assert result.is_error
        assert "No run" in text_of(result)


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"api_host": "127.0.0.1", "api_port": 8000}, "http://127.0.0.1:8000"),
        ({"api_host": "::1", "api_port": 9000}, "http://[::1]:9000"),
        ({"api_host": "10.0.0.5", "api_token": TOKEN}, "http://10.0.0.5:8000"),
        ({"api_host": "0.0.0.0", "api_token": TOKEN}, None),
        ({"api_host": "::", "api_token": TOKEN}, None),
        (
            {"api_host": "0.0.0.0", "api_token": TOKEN, "api_public_url": "https://leads.example/"},
            "https://leads.example",
        ),
    ],
)
def test_download_links_use_the_public_url_or_a_reachable_bind_address(
    overrides: dict[str, Any], expected: str | None
) -> None:
    assert api_base_url(Settings(_env_file=None, **overrides)) == expected


def test_server_instructions_stop_polling_on_every_terminal_status() -> None:
    assert all(status in mcp_server.INSTRUCTIONS for status in TERMINAL)


async def test_http_mode_rejects_a_missing_or_wrong_token() -> None:
    async def ok(scope: Any, receive: Any, send: Any) -> None:
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    app = require_bearer(ok, TOKEN)
    transport = httpx2.ASGITransport(app=app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://test") as http:
        assert (await http.post("/mcp")).status_code == 401
        wrong = {"Authorization": "Bearer nope"}
        assert (await http.post("/mcp", headers=wrong)).status_code == 401
        right = {"Authorization": f"Bearer {TOKEN}"}
        assert (await http.post("/mcp", headers=right)).status_code == 200


async def test_get_pipeline_counts_each_status_and_shows_cards(
    server: MCPServer[Pool], conn: Conn
) -> None:
    first, second, _ = await seed(
        conn, make_lead("Plomberie Une"), make_lead("Plomberie Deux"), make_lead("Pas Ajoutee")
    )
    await update_places(conn, [first], PlaceChanges(in_crm=True))
    await update_places(
        conn, [second], PlaceChanges(status=PlaceStatus.MEETING, follow_up_at=date(2026, 12, 21))
    )
    async with Client(server, raise_exceptions=True) as client:
        board = await call(client, "get_pipeline")
    columns = {column["status"]: column for column in board["columns"]}
    assert list(columns) == ["new", "contacted", "meeting", "won", "lost"]
    assert [card["id"] for card in columns["new"]["cards"]] == [first]
    [card] = columns["meeting"]["cards"]
    assert (card["name"], card["follow_up_at"]) == ("Plomberie Deux", "2026-12-21")
    assert board["list_name"] is None


async def test_get_pipeline_filters_by_a_list_name_in_any_case(
    server: MCPServer[Pool], conn: Conn
) -> None:
    first, _ = await seed(conn, make_lead("Plomberie Une"), make_lead("Plomberie Deux"))
    saved = await lists.create_list(conn, "To call")
    await lists.add_places(conn, saved.id, [first])
    async with Client(server, raise_exceptions=True) as client:
        board = await call(client, "get_pipeline", list_name="TO CALL")
        assert board["list_name"] == "To call"
        assert [card["id"] for card in board["columns"][0]["cards"]] == [first]
        missing = await client.call_tool("get_pipeline", {"list_name": "Nope"})
    assert missing.is_error
    assert 'No list named "Nope"; the lists are: "To call"' in text_of(missing)


async def test_add_to_list_creates_the_list_once_and_reports_what_changed(
    server: MCPServer[Pool], conn: Conn
) -> None:
    first, second = await seed(conn, make_lead("Plomberie Une"), make_lead("Plomberie Deux"))
    async with Client(server, raise_exceptions=True) as client:
        made = await call(client, "add_to_list", list_name=" Laval plumbers ", place_ids=[first])
        again = await call(
            client, "add_to_list", list_name="laval PLUMBERS", place_ids=[first, second]
        )
    assert (made["created"], made["list_name"], made["added"]) == (True, "Laval plumbers", [first])
    assert (again["created"], again["added"], again["already_on_list"]) == (
        False,
        [second],
        [first],
    )
    assert again["place_count"] == 2
    assert [found.name for found in await lists.all_lists(conn)] == ["Laval plumbers"]


async def test_add_to_list_names_unknown_places_and_changes_nothing(
    server: MCPServer[Pool], conn: Conn
) -> None:
    [place] = await seed(conn, make_lead("Plomberie Une"))
    async with Client(server, raise_exceptions=True) as client:
        result = await client.call_tool(
            "add_to_list", {"list_name": "To call", "place_ids": [place, 999999]}
        )
        empty = await client.call_tool("add_to_list", {"list_name": "To call", "place_ids": []})
    assert result.is_error
    assert "No place with id 999999" in text_of(result)
    assert empty.is_error
    assert await lists.all_lists(conn) == []


async def test_draft_pitch_writes_a_template_pitch_and_logs_it(
    server: MCPServer[Pool], conn: Conn
) -> None:
    place, site = await seed(
        conn, make_lead("Plomberie Une"), make_lead("Site Complet", presence=Presence.HAS_SITE)
    )
    async with Client(server, raise_exceptions=True) as client:
        email = await call(client, "draft_pitch", place_id=place)
        pitch = await call(client, "draft_pitch", place_id=place, channel="call", language="pt")
        refused = await client.call_tool("draft_pitch", {"place_id": site})
        missing = await client.call_tool("draft_pitch", {"place_id": 999999})
    assert (email["channel"], email["language"], email["drafter"]) == ("email", "en", "template")
    assert "Plomberie Une" in email["subject"]
    assert (pitch["language"], len(pitch["talking_points"])) == ("pt", 3)
    assert refused.is_error
    assert "has its own website" in text_of(refused)
    assert "No place 999999" in text_of(missing)
    cursor = await conn.execute("SELECT count(*) FROM activity WHERE kind = 'pitch'")
    assert await cursor.fetchone() == (2,)


async def test_top_leads_carry_place_ids_for_add_to_list(
    server: MCPServer[Pool], worker: RunDeps
) -> None:
    async with Client(server, raise_exceptions=True) as client:
        planned = await plan(client)
        started = await call(client, "find_leads", plan_id=planned["plan_id"], max_usd=5)
        await work_once(worker)
        run = await call(client, "get_run", run_id=started["run_id"])
        ids = [lead["id"] for lead in run["top_leads"][:2]]
        added = await call(client, "add_to_list", list_name="Best", place_ids=ids)
    assert sorted(added["added"]) == sorted(ids)
