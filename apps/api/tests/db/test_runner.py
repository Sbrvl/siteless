"""Runs executed end to end against Postgres, with Serper replayed or mocked."""

import asyncio
import json
from collections.abc import AsyncIterator, Awaitable, Callable, Coroutine
from dataclasses import replace
from datetime import datetime
from typing import Literal
from uuid import UUID

import httpx2
import psycopg
import pytest
from psycopg_pool import AsyncConnectionPool

from siteless.cost import SERPER_USD_PER_CREDIT, estimate_cost
from siteless.db.leads import run_leads
from siteless.db.pool import Conn
from siteless.db.queue import (
    RunStatus,
    claim_next_run,
    enqueue_run,
    events_since,
    get_run,
    request_cancel,
)
from siteless.models import Area, Presence
from siteless.planner import City, SearchPlan, Term, recorded_plan
from siteless.runner import RunDeps, execute_run, serper_client
from siteless.serper import MemoryCache, SerperClient
from siteless.settings import Settings
from siteless.sources import PlaceSearch, SourceResult
from siteless.worker import work_once, work_until

Handler = Callable[[httpx2.Request], httpx2.Response]
SlowHandler = Callable[[httpx2.Request], Coroutine[None, None, httpx2.Response]]
MakeDeps = Callable[..., "RunDeps"]


def serper_cost(queries: int, credits: int, usd: float, label: str) -> dict[str, object]:
    return {"queries": queries, "credits": credits, "usd": usd, "source": "serper", "label": label}


async def enqueue(conn: Conn, plan: SearchPlan) -> None:
    estimate = estimate_cost(plan, credits_per_query=3, usd_per_credit=SERPER_USD_PER_CREDIT)
    await enqueue_run(
        conn, plan.niche, plan.region, plan.country, plan.model_dump(), estimate.model_dump()
    )


@pytest.fixture
async def demo_deps(pool: AsyncConnectionPool[Conn], conninfo: str) -> AsyncIterator[RunDeps]:
    settings = Settings(database_url=conninfo, demo_mode=True)
    async with serper_client(settings, pool) as serper:
        yield RunDeps(pool=pool, source=serper, settings=settings, worker_id="w1", paid=False)


@pytest.fixture
async def live_deps(pool: AsyncConnectionPool[Conn], conninfo: str) -> AsyncIterator[MakeDeps]:
    settings = Settings(database_url=conninfo, serper_api_key="k" * 40, run_max_usd=0.01)
    clients: list[httpx2.AsyncClient] = []

    def make(handler: Handler | SlowHandler, cache: MemoryCache | None = None) -> RunDeps:
        http = httpx2.AsyncClient(transport=httpx2.MockTransport(handler))
        clients.append(http)
        serper = SerperClient("key", http=http, rps=1000, cache=cache or MemoryCache())
        return RunDeps(pool=pool, source=serper, settings=settings, worker_id="w1")

    yield make
    for http in clients:
        await http.aclose()


def laval_plan(*cities: str) -> SearchPlan:
    return SearchPlan(
        niche="plumber",
        region="QC",
        country="CA",
        sub_niches=[Term(text="plumber", language="en")],
        cities=[City(name=city, region="QC") for city in cities],
        dropped=[],
    )


def serper_reply(credits: int) -> Handler:
    def handle(request: httpx2.Request) -> httpx2.Response:
        q = json.loads(request.content)["q"]
        place = {"title": f"Plomberie {q}", "address": f"1 rue Fictive, {q}", "cid": q}
        return httpx2.Response(200, json={"places": [place], "credits": credits})

    return handle


async def test_demo_run_end_to_end_then_nothing_is_new(conn: Conn, demo_deps: RunDeps) -> None:
    plan = recorded_plan("plumber", "Montreal")
    await enqueue(conn, plan)
    assert await work_once(demo_deps)
    first = await events_since(conn, (runs := await _runs(conn))[0], 0)
    run = await get_run(conn, runs[0])
    assert run is not None
    assert run.status is RunStatus.DONE
    assert run.cost == {
        "queries": len(plan.queries()),
        "credits": 0,
        "usd": 0.0,
        "source": "serper",
        "label": "free",
    }
    leads = await run_leads(conn, run.id)
    assert leads
    assert all(lead.is_new for lead in leads)
    assert {"status", "query_done", "leads", "cost"} <= {event.kind for event in first}
    assert first[-1].payload == {"status": "done", "error": None, "failed_queries": 0}

    await enqueue(conn, plan)
    assert await work_once(demo_deps)
    second = await run_leads(conn, (await _runs(conn))[1])
    assert len(second) == len(leads)
    assert not any(lead.is_new for lead in second)
    assert not await work_once(demo_deps)


async def test_demo_run_outside_canada_reads_phones_and_presence_locally(
    conn: Conn, demo_deps: RunDeps
) -> None:
    plan = recorded_plan("Klempner", "Berlin")
    await enqueue(conn, plan)
    assert await work_once(demo_deps)
    run = await get_run(conn, (await _runs(conn))[0])
    assert run is not None
    assert (run.status, run.country) == (RunStatus.DONE, "DE")
    leads = {lead.name: lead for lead in await run_leads(conn, run.id)}
    assert len(leads) == 8, "three fixtures share places, so each is stored once"
    assert {lead.country for lead in leads.values()} == {"DE"}
    assert all(lead.phone_e164 and lead.phone_e164.startswith("+4930") for lead in leads.values())
    assert leads["Klempnerei Muster"].phone_display == "+49 30 23125101"
    assert leads["Sanitär Beispiel GmbH"].presence is Presence.SOCIAL_ONLY
    assert any("Yellow Pages" in s for s in leads["Sanitär Beispiel GmbH"].signals)
    assert leads["Bad & Rohr Fiktiv"].presence is Presence.HAS_SITE
    assert leads["Klempnerei Muster"].category == "plumber"


async def test_off_niche_results_sink_with_a_reason(conn: Conn, demo_deps: RunDeps) -> None:
    plan = recorded_plan("plumber", "Montreal")
    await enqueue(conn, plan)
    await work_once(demo_deps)
    leads = await run_leads(conn, (await _runs(conn))[0])
    off = [lead for lead in leads if lead.category != "plumber"]
    assert off, "the demo fixtures include an off-niche place"
    for lead in off:
        assert any("not plumber" in reason for reason in lead.reasons)


async def test_a_niche_typed_in_german_still_sinks_off_niche_results(
    conn: Conn, demo_deps: RunDeps
) -> None:
    await enqueue(conn, recorded_plan("Klempner", "Berlin"))
    await work_once(demo_deps)
    leads = {lead.name: lead for lead in await run_leads(conn, (await _runs(conn))[0])}
    heating = leads["Heizung Exempel"]
    assert heating.category == "hvac"
    assert any("not plumber" in reason for reason in heating.reasons)
    assert not any("not plumber" in r for r in leads["Klempnerei Muster"].reasons)


async def test_cancel_stops_the_run(conn: Conn, demo_deps: RunDeps) -> None:
    await enqueue(conn, recorded_plan("plumber", "Montreal"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    assert await request_cancel(conn, run.id)
    await execute_run(run, deps=demo_deps)
    finished = await get_run(conn, run.id)
    assert finished is not None
    assert finished.status is RunStatus.CANCELLED
    assert await run_leads(conn, run.id) == []


async def test_run_stops_capped_before_passing_max_usd(conn: Conn, live_deps: MakeDeps) -> None:
    # Estimated at 9 credits ($0.009), but Serper bills 9 per query: the second would pass $0.01.
    await enqueue(conn, laval_plan("Laval", "Montréal", "Longueuil"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    await execute_run(run, deps=live_deps(serper_reply(credits=9)))
    finished = await get_run(conn, run.id)
    assert finished is not None
    assert finished.status is RunStatus.CAPPED
    assert finished.cost == {
        "queries": 1,
        "credits": 9,
        "usd": 0.009,
        "source": "serper",
        "label": "9 credits · $0.01",
    }
    assert "RUN_MAX_USD" in (finished.error or "")


async def test_plan_over_the_cap_never_searches(conn: Conn, live_deps: MakeDeps) -> None:
    calls: list[httpx2.Request] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        calls.append(request)
        return serper_reply(3)(request)

    await enqueue(conn, laval_plan(*(f"Ville {n}" for n in range(4))))  # $0.012 estimated
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    await execute_run(run, deps=live_deps(handle))
    finished = await get_run(conn, run.id)
    assert finished is not None
    assert finished.status is RunStatus.CAPPED
    assert calls == []


async def test_failed_query_is_reported_and_the_run_continues(
    conn: Conn, live_deps: MakeDeps
) -> None:
    def handle(request: httpx2.Request) -> httpx2.Response:
        if "Laval" in json.loads(request.content)["q"]:
            return httpx2.Response(400, json={"message": "Query not allowed"})
        return serper_reply(3)(request)

    await enqueue(conn, laval_plan("Laval", "Montréal"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    await execute_run(run, deps=live_deps(handle))
    finished = await get_run(conn, run.id)
    assert finished is not None
    assert finished.status is RunStatus.DONE
    events = await events_since(conn, run.id, 0)
    assert len([e for e in events if e.kind == "error"]) == 1
    assert events[-1].payload == {"status": "done", "error": None, "failed_queries": 1}
    assert len(await run_leads(conn, run.id)) == 1


async def test_a_run_whose_every_query_failed_has_failed(conn: Conn, live_deps: MakeDeps) -> None:
    def handle(_: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(400, json={"message": "Query not allowed"})

    await enqueue(conn, laval_plan("Laval", "Montréal"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    await execute_run(run, deps=live_deps(handle))
    finished = await get_run(conn, run.id)
    assert finished is not None
    assert finished.status is RunStatus.FAILED
    assert "Every query failed" in (finished.error or "")
    assert "Query not allowed" in (finished.error or "")
    final = (await events_since(conn, run.id, 0))[-1].payload
    assert (final["status"], final["failed_queries"]) == ("failed", 2)


async def test_rejected_key_fails_the_run_with_the_fix(conn: Conn, live_deps: MakeDeps) -> None:
    await enqueue(conn, laval_plan("Laval", "Montréal"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    await execute_run(run, deps=live_deps(lambda _: httpx2.Response(401)))
    finished = await get_run(conn, run.id)
    assert finished is not None
    assert finished.status is RunStatus.FAILED
    assert "SERPER_API_KEY" in (finished.error or "")


async def test_lost_lease_leaves_the_run_to_its_new_owner(conn: Conn, demo_deps: RunDeps) -> None:
    await enqueue(conn, recorded_plan("plumber", "Montreal"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    await conn.execute("UPDATE runs SET worker_id = 'w2' WHERE id = %s", (run.id,))
    await execute_run(run, deps=demo_deps)
    after = await get_run(conn, run.id)
    assert after is not None
    assert after.status is RunStatus.PLANNING
    assert after.worker_id == "w2"


async def test_a_retry_counts_what_the_crashed_attempt_spent(
    conn: Conn, live_deps: MakeDeps
) -> None:
    # The first attempt pays 5 credits ($0.005) for Laval, then its worker dies on Montréal.
    cache = MemoryCache()
    hang = asyncio.Event()

    async def first_attempt(request: httpx2.Request) -> httpx2.Response:
        if "Montréal" in json.loads(request.content)["q"]:
            await hang.wait()
        return serper_reply(credits=5)(request)

    await enqueue(conn, laval_plan("Laval", "Montréal", "Longueuil"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    crashed = asyncio.create_task(execute_run(run, deps=live_deps(first_attempt, cache)))
    await _until(lambda: _cost(conn, run.id), serper_cost(1, 5, 0.005, "5 credits · $0.01"))
    crashed.cancel()
    await expire_lease(conn, run.id)

    retry = await claim_next_run(conn, "w2", 60)
    assert retry is not None
    retry_deps = replace(live_deps(serper_reply(credits=5), cache), worker_id="w2")
    await execute_run(retry, deps=retry_deps)
    finished = await get_run(conn, run.id)
    assert finished is not None
    # Laval replays from the cache for free and Montréal pays 5 more: $0.010 in all, so
    # Longueuil would pass RUN_MAX_USD=0.01.
    assert finished.status is RunStatus.CAPPED
    assert finished.cost == serper_cost(2, 10, 0.01, "10 credits · $0.01")
    hang.set()


async def test_a_worker_that_lost_the_run_mid_query_stores_nothing(
    conn: Conn, live_deps: MakeDeps
) -> None:
    await enqueue(conn, laval_plan("Laval"))
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None

    async def taken_over_meanwhile(request: httpx2.Request) -> httpx2.Response:
        await conn.execute("UPDATE runs SET worker_id = 'w2' WHERE id = %s", (run.id,))
        return serper_reply(credits=3)(request)

    await execute_run(run, deps=live_deps(taken_over_meanwhile))
    after = await get_run(conn, run.id)
    assert after is not None
    assert (after.worker_id, after.cost) == ("w2", None)
    assert await run_leads(conn, run.id) == []


async def test_heartbeat_renews_the_lease_then_stops_when_it_is_lost(
    conn: Conn, live_deps: MakeDeps
) -> None:
    searching, gate = asyncio.Event(), asyncio.Event()

    async def slow(request: httpx2.Request) -> httpx2.Response:
        searching.set()
        await gate.wait()
        return serper_reply(credits=3)(request)

    await enqueue(conn, laval_plan("Laval"))
    deps = replace(live_deps(slow), lease_seconds=1)
    worker = asyncio.create_task(work_once(deps, renew_seconds=0.05))
    await asyncio.wait_for(searching.wait(), 2)
    run_id = (await _runs(conn))[0]
    before = await _lease(conn, run_id)
    await asyncio.sleep(0.2)
    assert await _lease(conn, run_id) > before

    await conn.execute("UPDATE runs SET worker_id = 'w2' WHERE id = %s", (run_id,))
    assert await asyncio.wait_for(worker, 2) is True
    assert _running_runs() == []
    gate.set()
    after = await get_run(conn, run_id)
    assert after is not None
    assert (after.worker_id, after.status, after.cost) == ("w2", RunStatus.SEARCHING, None)


async def test_a_failing_heartbeat_cancels_the_run_task(
    conn: Conn, live_deps: MakeDeps, monkeypatch: pytest.MonkeyPatch
) -> None:
    gate = asyncio.Event()

    async def slow(request: httpx2.Request) -> httpx2.Response:
        await gate.wait()
        return serper_reply(credits=3)(request)

    async def broken_renew(*_: object) -> bool:
        raise psycopg.OperationalError("server closed the connection")

    monkeypatch.setattr("siteless.worker.renew_lease", broken_renew)
    await enqueue(conn, laval_plan("Laval"))
    with pytest.raises(psycopg.OperationalError):
        await work_once(live_deps(slow), renew_seconds=0.05)
    assert _running_runs() == []
    gate.set()
    await asyncio.sleep(0.1)
    assert await run_leads(conn, (await _runs(conn))[0]) == []


async def test_the_worker_loop_survives_a_database_error(
    demo_deps: RunDeps, monkeypatch: pytest.MonkeyPatch
) -> None:
    stop = asyncio.Event()
    calls = 0

    async def flaky(_: RunDeps) -> bool:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise psycopg.OperationalError("the database system is starting up")
        stop.set()
        return False

    monkeypatch.setattr("siteless.worker.work_once", flaky)
    await asyncio.wait_for(work_until(demo_deps, stop=stop, poll_seconds=0.01), 2)
    assert calls == 2


def _running_runs() -> list[asyncio.Task[object]]:
    return [task for task in asyncio.all_tasks() if task.get_coro().__name__ == "execute_run"]  # type: ignore[union-attr]


async def _until(probe: Callable[[], Awaitable[object]], expected: object) -> None:
    async with asyncio.timeout(2):
        while await probe() != expected:  # noqa: ASYNC110 (polling the database)
            await asyncio.sleep(0.01)


async def _cost(conn: Conn, run_id: UUID) -> object:
    run = await get_run(conn, run_id)
    assert run is not None
    return run.cost


async def _lease(conn: Conn, run_id: UUID) -> datetime:
    run = await get_run(conn, run_id)
    assert run is not None
    assert run.lease_until is not None
    return run.lease_until


async def expire_lease(conn: Conn, run_id: UUID) -> None:
    await conn.execute(
        "UPDATE runs SET lease_until = now() - interval '1 second' WHERE id = %s", (run_id,)
    )


async def _runs(conn: Conn) -> list[UUID]:
    cursor = await conn.execute("SELECT id FROM runs ORDER BY created_at, id")
    return [row[0] for row in await cursor.fetchall()]


async def test_an_area_run_searches_around_the_circle_and_stores_the_area_name(
    conn: Conn, live_deps: MakeDeps
) -> None:
    sent: list[dict[str, object]] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        sent.append(json.loads(request.content))
        place = {
            "title": "Elektro Fiktiv",
            "address": "1 Fiktivstraße, 10999 Berlin",
            "placeId": "ChIJsyntheticArea1",
            "thumbnailUrl": "https://lh3.googleusercontent.com/p/synthetic",
            "openingHours": {"Monday": "8 AM-6 PM"},
        }
        return httpx2.Response(200, json={"places": [place], "credits": 3})

    area = Area(lat=52.4986, lng=13.403, radius_km=2)
    plan = SearchPlan(
        niche="Elektriker",
        region="Kreuzberg",
        country="DE",
        sub_niches=[Term(text="Elektriker", language="de")],
        cities=[City(name="Kreuzberg", region="", lat=area.lat, lng=area.lng, radius_km=2)],
        dropped=[],
        area=area,
    )
    await enqueue(conn, plan)
    assert await work_once(live_deps(handle))

    assert sent == [
        {"q": "Elektriker", "gl": "de", "hl": "en", "page": 1, "ll": "@52.498600,13.403000,14z"}
    ]
    (lead,) = await run_leads(conn, (await _runs(conn))[0])
    assert (lead.city, lead.country) == ("Kreuzberg", "DE")
    assert lead.opening_hours == {"Monday": "8 AM-6 PM"}
    assert lead.has_photo


async def test_each_search_is_announced_before_it_answers(
    conn: Conn, pool: AsyncConnectionPool[Conn], conninfo: str
) -> None:
    """A slow first search (a minute on a busy free instance) must not leave the run silent."""
    seen: list[list[str]] = []

    class WatchedSource:
        name: Literal["osm"] = "osm"

        async def search(self, search: PlaceSearch) -> SourceResult:
            async with pool.connection() as watcher:
                run_id = (await _runs(watcher))[0]
                seen.append([event.kind for event in await events_since(watcher, run_id, 0)])
            return SourceResult(places=(), credits=0, cached=False)

    settings = Settings(database_url=conninfo, place_source="osm")
    deps = RunDeps(pool=pool, source=WatchedSource(), settings=settings, worker_id="w1", paid=False)
    await enqueue(conn, laval_plan("Laval", "Terrebonne"))

    assert await work_once(deps)

    assert [kinds[-1] for kinds in seen] == ["query_started", "query_started"]
    events = await events_since(conn, (await _runs(conn))[0], 0)
    started = [event.payload for event in events if event.kind == "query_started"]
    assert started == [
        {"term": "plumber", "city": "Laval", "index": 1, "source": "osm"},
        {"term": "plumber", "city": "Terrebonne", "index": 2, "source": "osm"},
    ]
