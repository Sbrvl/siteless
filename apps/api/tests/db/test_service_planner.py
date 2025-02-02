"""Live runs plan with the free planner when no LLM key is set (decisions D13 and D24)."""

import pytest
from conftest import load_gazetteer
from psycopg import AsyncConnection

from siteless import service
from siteless.db.pool import Conn
from siteless.gazetteer.pg import LOADING_LOCK_ID
from siteless.models import Area
from siteless.planner import City, PlanningError, SearchPlan, Where
from siteless.settings import Settings

LIVE_WITHOUT_LLM = Settings(_env_file=None, serper_api_key="serper-test-key", llm_api_key=None)
WITH_LLM = Settings(_env_file=None, llm_api_key="llm-test-key")


async def test_a_live_plan_without_an_llm_key_uses_the_gazetteer(conn: Conn) -> None:
    await load_gazetteer(conn)

    stored = await service.make_plan(conn, LIVE_WITHOUT_LLM, "plombier", "Laval, QC")

    assert stored.country == "CA"
    assert stored.plan.usage.input_tokens == 0
    assert stored.plan.cities[0].name == "Laval"


async def test_a_live_area_plan_without_an_llm_key(conn: Conn) -> None:
    await load_gazetteer(conn)

    stored = await service.make_plan(
        conn, LIVE_WITHOUT_LLM, "roofer", Area(lat=33.66, lng=-95.55, radius_km=5)
    )

    assert (stored.country, stored.plan.cities[0].name) == ("US", "Paris")


async def test_an_area_before_the_gazetteer_is_loaded_says_so(conn: Conn) -> None:
    area = Area(lat=45.57, lng=-73.69, radius_km=5)
    with pytest.raises(PlanningError, match="siteless gazetteer load"):
        await service.make_plan(conn, LIVE_WITHOUT_LLM, "plumber", area)


async def test_a_plan_while_the_gazetteer_loads_says_to_wait(conn: Conn, conninfo: str) -> None:
    async with await AsyncConnection.connect(conninfo, autocommit=True) as loader:
        await loader.execute("SELECT pg_advisory_lock(%s)", (LOADING_LOCK_ID,))
        with pytest.raises(PlanningError, match="still loading; try again in a minute"):
            await service.make_plan(conn, LIVE_WITHOUT_LLM, "plumber", "Laval")


async def test_an_unloaded_gazetteer_says_how_to_load_it(conn: Conn) -> None:
    with pytest.raises(PlanningError, match="siteless gazetteer load"):
        await service.make_plan(conn, LIVE_WITHOUT_LLM, "plumber", "Laval")


async def test_a_model_plan_gets_coordinates_for_cities_it_left_unplaced(
    conn: Conn, monkeypatch: pytest.MonkeyPatch
) -> None:
    await load_gazetteer(conn)

    async def model_plan(niche: str, where: Where, *, settings: Settings) -> SearchPlan:
        cities = [City(name="Laval", region="QC")]
        return SearchPlan(
            niche=niche, region="Laval", country="CA", sub_niches=[], cities=cities, dropped=[]
        )

    monkeypatch.setattr(service, "plan_search", model_plan)
    stored = await service.make_plan(conn, WITH_LLM, "plombier", "Laval")

    laval = stored.plan.cities[0]
    assert (laval.lat, laval.lng) == (45.5695, -73.692)
    assert laval.radius_km is not None
