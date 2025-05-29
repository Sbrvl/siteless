"""The HTTP API over a real Postgres, driven in-process through the ASGI transport."""

import json
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from typing import Any

import httpx2
import pytest
from psycopg_pool import AsyncConnectionPool

from siteless.api import create_app
from siteless.db.pool import Conn
from siteless.runner import RunDeps, serper_client
from siteless.settings import Settings
from siteless.worker import work_once

TOKEN = "t" * 40
type ClientFactory = Callable[..., AbstractAsyncContextManager[httpx2.AsyncClient]]


@pytest.fixture
def api(conninfo: str) -> ClientFactory:
    @asynccontextmanager
    async def open_client(**overrides: Any) -> AsyncIterator[httpx2.AsyncClient]:
        app = create_app(Settings(database_url=conninfo, serper_api_key=None, **overrides))
        async with app.router.lifespan_context(app):
            transport = httpx2.ASGITransport(app=app)
            async with httpx2.AsyncClient(transport=transport, base_url="http://test") as client:
                yield client

    return open_client


@pytest.fixture
async def client(api: ClientFactory, conn: Conn) -> AsyncIterator[httpx2.AsyncClient]:
    async with api() as opened:
        yield opened


@pytest.fixture
async def worker(pool: AsyncConnectionPool[Conn], conninfo: str) -> AsyncIterator[RunDeps]:
    settings = Settings(database_url=conninfo, serper_api_key=None)
    async with serper_client(settings, pool) as serper:
        yield RunDeps(pool=pool, serper=serper, settings=settings, worker_id="w1", paid=False)


async def finished_run(client: httpx2.AsyncClient, worker: RunDeps) -> dict[str, Any]:
    plan = await client.post("/plans", json={"niche": "plumber", "region": "Montreal"})
    assert plan.status_code == 201, plan.text
    run = await client.post("/runs", json={"plan_id": plan.json()["id"]})
    assert run.status_code == 201, run.text
    assert await work_once(worker)
    body: dict[str, Any] = (await client.get(f"/runs/{run.json()['id']}")).json()
    return body


async def test_health_reports_demo_mode_without_secrets(client: httpx2.AsyncClient) -> None:
    response = await client.get("/health")
    assert response.json()["mode"] == "demo"
    assert response.json()["keys"] == {"serper": False, "llm": False}


async def test_plan_run_leads_and_export(client: httpx2.AsyncClient, worker: RunDeps) -> None:
    run = await finished_run(client, worker)
    assert run["status"] == "done"
    assert run["cost"]["usd"] == 0
    assert (run["country"], run["plan"]["country"]) == ("CA", "CA")
    leads = (await client.get(f"/runs/{run['id']}/leads", params={"sort": "name"})).json()
    assert leads
    assert {lead["country"] for lead in leads} == {"CA"}
    assert all(lead["phone_display"].startswith("+1 ") for lead in leads if lead["phone_e164"])
    assert [lead["name"] for lead in leads] == sorted(lead["name"] for lead in leads)
    export = await client.get(f"/runs/{run['id']}/export", params={"format": "csv"})
    assert export.content.startswith(b"\xef\xbb\xbf")
    assert "attachment" in export.headers["content-disposition"]


async def test_a_plan_outside_canada_carries_its_country(
    client: httpx2.AsyncClient, worker: RunDeps
) -> None:
    plan = await client.post("/plans", json={"niche": "Klempner", "region": "Berlin"})
    assert plan.status_code == 201, plan.text
    assert (plan.json()["country"], plan.json()["plan"]["country"]) == ("DE", "DE")
    run = (await client.post("/runs", json={"plan_id": plan.json()["id"]})).json()
    assert run["country"] == "DE"
    assert await work_once(worker)
    leads = (await client.get(f"/runs/{run['id']}/leads")).json()
    assert leads
    assert all(lead["phone_display"].startswith("+49 30 ") for lead in leads)
    hubspot = await client.get(f"/runs/{run['id']}/export", params={"format": "hubspot"})
    assert ",Germany," in hubspot.text


async def test_unknown_sort_field_is_rejected(client: httpx2.AsyncClient, worker: RunDeps) -> None:
    run = await finished_run(client, worker)
    response = await client.get(f"/runs/{run['id']}/leads", params={"sort": "name; DROP TABLE x"})
    assert response.status_code == 422


async def test_unknown_plan_and_run_are_404(client: httpx2.AsyncClient) -> None:
    missing = "00000000-0000-0000-0000-000000000000"
    unknown_plan = await client.post("/runs", json={"plan_id": missing})
    assert unknown_plan.status_code == 404
    assert unknown_plan.json()["detail"] == f"No plan {missing}; make a plan first with POST /plans"
    assert (await client.get(f"/runs/{missing}/leads")).status_code == 404
    assert (await client.get(f"/runs/{missing}/events")).status_code == 404


async def test_demo_plan_outside_the_recordings_explains_itself(
    client: httpx2.AsyncClient,
) -> None:
    response = await client.post("/plans", json={"niche": "astronaut", "region": "Mars"})
    assert response.status_code == 422
    assert "Demo mode" in response.json()["detail"]


async def test_sse_replays_after_last_event_id(client: httpx2.AsyncClient, worker: RunDeps) -> None:
    run = await finished_run(client, worker)
    url = f"/runs/{run['id']}/events"
    every = parse_sse((await client.get(url)).text)
    assert every[-1]["event"] == "status"
    resumed = parse_sse((await client.get(url, headers={"Last-Event-ID": every[4]["id"]})).text)
    assert resumed == every[5:]


async def test_cancel_a_queued_run_then_conflict(client: httpx2.AsyncClient) -> None:
    plan = (await client.post("/plans", json={"niche": "plumber", "region": "Montreal"})).json()
    run = (await client.post("/runs", json={"plan_id": plan["id"]})).json()
    cancelled = await client.post(f"/runs/{run['id']}/cancel")
    assert cancelled.json()["status"] == "cancelled"
    stream = parse_sse((await client.get(f"/runs/{run['id']}/events")).text)
    assert [(e["event"], json.loads(e["data"])["status"]) for e in stream] == [
        ("status", "cancelled")
    ]
    assert (await client.post(f"/runs/{run['id']}/cancel")).status_code == 409


async def test_patch_place_status_and_note(client: httpx2.AsyncClient, worker: RunDeps) -> None:
    run = await finished_run(client, worker)
    lead = (await client.get(f"/runs/{run['id']}/leads")).json()[0]
    patch = {"status": "contacted", "note": "Rappeler lundi"}
    updated = await client.patch(f"/places/{lead['id']}", json=patch)
    assert updated.status_code == 200
    assert (updated.json()["status"], updated.json()["note"]) == ("contacted", "Rappeler lundi")
    bad = await client.patch(f"/places/{lead['id']}", json={"status": "sold"})
    assert bad.status_code == 422
    assert (await client.patch("/places/999999", json=patch)).status_code == 404


async def test_token_is_required_when_set(api: ClientFactory, conn: Conn) -> None:
    async with api(api_token=TOKEN) as client:
        assert (await client.get("/runs")).status_code == 401
        wrong = {"Authorization": "Bearer " + "x" * 40}
        assert (await client.get("/runs", headers=wrong)).status_code == 401
        right = {"Authorization": f"Bearer {TOKEN}"}
        assert (await client.get("/runs", headers=right)).status_code == 200
        assert (await client.get("/health")).status_code == 200


async def test_cors_allows_only_the_web_origin(client: httpx2.AsyncClient) -> None:
    allowed = await client.get("/health", headers={"Origin": "http://localhost:3000"})
    other = await client.get("/health", headers={"Origin": "https://evil.example"})
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "access-control-allow-origin" not in other.headers


def parse_sse(text: str) -> list[dict[str, str]]:
    events = []
    for block in text.strip().split("\n\n"):
        fields = dict(
            line.split(": ", 1) for line in block.splitlines() if not line.startswith(":")
        )
        if fields:
            events.append(fields)
    return events


async def test_runs_report_lead_counts(client: httpx2.AsyncClient, worker: RunDeps) -> None:
    first = await finished_run(client, worker)
    assert first["leads"] > 0
    assert first["new_leads"] == first["leads"]
    second = await finished_run(client, worker)
    listed = {run["id"]: run for run in (await client.get("/runs")).json()}
    assert listed[second["id"]]["leads"] == first["leads"]
    assert listed[second["id"]]["new_leads"] == 0
    assert listed[first["id"]]["new_leads"] == first["leads"]
