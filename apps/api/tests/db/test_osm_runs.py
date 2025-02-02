"""Runs against the free OpenStreetMap source, with Overpass mocked and Postgres real."""

from pathlib import Path
from urllib.parse import parse_qs
from uuid import UUID

import httpx2
from conftest import ClientFactory, load_gazetteer
from psycopg_pool import AsyncConnectionPool

from siteless.cost import SERPER_USD_PER_CREDIT, estimate_cost
from siteless.db.cache import PostgresCache
from siteless.db.leads import run_leads
from siteless.db.pool import Conn
from siteless.db.queue import RunStatus, enqueue_run, get_run
from siteless.models import Presence
from siteless.osm import OverpassSource
from siteless.planner import City, SearchPlan, Term
from siteless.runner import RunDeps, place_source
from siteless.serper import SerperClient
from siteless.settings import Settings
from siteless.worker import work_once

FIXTURE = Path(__file__).parents[2] / "fixtures" / "overpass" / "plumbers-laval.json"
PLAN = SearchPlan(
    niche="plombier",
    niche_en="plumber",
    region="Laval",
    country="CA",
    sub_niches=[Term(text="plombier", language="fr"), Term(text="Rohrreinigung", language="de")],
    cities=[City(name="Laval", region="QC", lat=45.57, lng=-73.69, radius_km=12)],
    dropped=[],
)


async def enqueue(conn: Conn, plan: SearchPlan) -> None:
    estimate = estimate_cost(
        plan, credits_per_query=3, usd_per_credit=SERPER_USD_PER_CREDIT, source="osm"
    )
    await enqueue_run(
        conn, plan.niche, plan.region, plan.country, plan.model_dump(), estimate.model_dump()
    )


async def test_an_openstreetmap_run_is_free_and_stores_tagged_places(
    conn: Conn, pool: AsyncConnectionPool[Conn], conninfo: str
) -> None:
    sent: list[str] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        sent.append(parse_qs(request.content.decode())["data"][0])
        return httpx2.Response(200, text=FIXTURE.read_text(encoding="utf-8"))

    settings = Settings(database_url=conninfo, place_source="osm", run_max_usd=0.01)
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(handle))
    source = OverpassSource(
        ["https://overpass.test/api/interpreter"], http=http, cache=PostgresCache(pool), rps=1000
    )
    deps = RunDeps(
        pool=pool, source=source, settings=settings, worker_id="w1", paid=settings.paid_search
    )
    await enqueue(conn, PLAN)

    assert await work_once(deps)

    # Both terms are plumbing, so they ask the same question: the second comes from the cache.
    assert len(sent) == 1
    assert '["craft"="plumber"](around:12000,45.570000,-73.690000)' in sent[0]
    cursor = await conn.execute("SELECT id FROM runs")
    (row,) = await cursor.fetchall()
    run = await get_run(conn, row[0])
    assert run is not None
    assert run.status is RunStatus.DONE
    assert run.cost == {
        "queries": 1,
        "credits": 0,
        "usd": 0.0,
        "source": "osm",
        "label": "free (OpenStreetMap)",
    }
    leads = {lead.name: lead for lead in await run_leads(conn, run.id)}
    assert len(leads) == 5
    assert {lead.source for lead in leads.values()} == {"osm"}
    dubois = leads["Plomberie Fictive Dubois"]
    assert (dubois.osm_id, dubois.presence, dubois.phone_e164) == (
        "node/9000000001",
        Presence.NONE,
        "+14505550101",
    )
    assert dubois.signals == ["No website is tagged in OpenStreetMap."]
    assert (dubois.osm_url, dubois.maps_url) == (
        "https://www.openstreetmap.org/node/9000000001",
        None,
    )
    assert (dubois.lat, dubois.lng, dubois.category) == (45.5902, -73.7151, "plumber")


async def test_a_city_without_coordinates_fails_its_query_with_a_way_out(
    conn: Conn, pool: AsyncConnectionPool[Conn], conninfo: str
) -> None:
    settings = Settings(database_url=conninfo, place_source="osm")
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(lambda _: httpx2.Response(500)))
    source = OverpassSource(
        ["https://overpass.test/api/interpreter"], http=http, cache=PostgresCache(pool), rps=1000
    )
    deps = RunDeps(pool=pool, source=source, settings=settings, worker_id="w1", paid=False)
    await enqueue(conn, PLAN.model_copy(update={"cities": [City(name="Laval", region="QC")]}))

    assert await work_once(deps)

    cursor = await conn.execute("SELECT status, error FROM runs")
    assert await cursor.fetchall() == [
        (
            "failed",
            "Every query failed; the last one with: Laval has no map position, which "
            "OpenStreetMap searches need; plan the search again",
        )
    ]


async def test_the_selection_point_picks_the_source_settings_name(
    pool: AsyncConnectionPool[Conn], conninfo: str
) -> None:
    free = Settings(database_url=conninfo, place_source="osm")
    async with place_source(free, pool) as source:
        assert isinstance(source, OverpassSource)
    demo = Settings(database_url=conninfo, demo_mode=True)
    async with place_source(demo, pool) as source:
        assert isinstance(source, SerperClient)
        assert demo.demo_mode
    paid = Settings(database_url=conninfo, serper_api_key="k" * 40)
    async with place_source(paid, pool) as source:
        assert isinstance(source, SerperClient)


async def test_a_keyless_install_plans_for_free_and_runs_on_openstreetmap(
    api: ClientFactory, conn: Conn, pool: AsyncConnectionPool[Conn], conninfo: str
) -> None:
    await load_gazetteer(conn)
    async with api(demo_mode=False) as client:
        health = (await client.get("/health")).json()
        plan = (
            await client.post("/plans", json={"niche": "plombier", "region": "Laval, QC"})
        ).json()
        run = (await client.post("/runs", json={"plan_id": plan["id"]})).json()
    assert (health["mode"], health["planner"], health["place_source"]) == (
        "live",
        "deterministic",
        "osm",
    )
    assert health["gazetteer"] == {"state": "loaded", "cities": 33}
    assert plan["estimate"]["usd"] == 0.0

    def handle(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(200, text=FIXTURE.read_text(encoding="utf-8"))

    settings = Settings(database_url=conninfo)
    http = httpx2.AsyncClient(transport=httpx2.MockTransport(handle))
    source = OverpassSource(
        ["https://overpass.test/api/interpreter"], http=http, cache=PostgresCache(pool), rps=1000
    )
    deps = RunDeps(
        pool=pool, source=source, settings=settings, worker_id="w1", paid=settings.paid_search
    )
    assert await work_once(deps)
    done = await get_run(conn, UUID(run["id"]))
    assert done is not None
    assert done.status is RunStatus.DONE
    assert done.cost is not None
    assert done.cost["source"] == "osm"
    assert {lead.source for lead in await run_leads(conn, done.id)} == {"osm"}
