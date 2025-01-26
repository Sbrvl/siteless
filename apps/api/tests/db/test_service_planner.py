"""Live runs plan with the free planner when no LLM key is set (decisions D13 and D24)."""

from pathlib import Path

import pytest

from siteless import service
from siteless.db.pool import Conn
from siteless.gazetteer.geonames import parse_admin_regions, parse_cities, parse_countries
from siteless.gazetteer.pg import SourceFile, replace_gazetteer
from siteless.models import Area
from siteless.planner import PlanningError
from siteless.settings import Settings

FIXTURES = Path(__file__).parents[1] / "fixtures" / "gazetteer"
LIVE_WITHOUT_LLM = Settings(_env_file=None, serper_api_key="serper-test-key", llm_api_key=None)


async def load(conn: Conn) -> None:
    def read(name: str) -> list[str]:
        return (FIXTURES / name).read_text(encoding="utf-8").splitlines()

    await replace_gazetteer(
        conn,
        cities=parse_cities(read("cities15000.txt")),
        countries=parse_countries(read("countryInfo.txt")),
        regions=parse_admin_regions(read("admin1CodesASCII.txt")),
        sources=(SourceFile("a", "0" * 64), SourceFile("b", "0" * 64), SourceFile("c", "0" * 64)),
    )


async def test_a_live_plan_without_an_llm_key_uses_the_gazetteer(conn: Conn) -> None:
    await load(conn)

    stored = await service.make_plan(conn, LIVE_WITHOUT_LLM, "plombier", "Laval, QC")

    assert stored.country == "CA"
    assert stored.plan.usage.input_tokens == 0
    assert stored.plan.cities[0].name == "Laval"


async def test_a_live_area_plan_without_an_llm_key(conn: Conn) -> None:
    await load(conn)

    stored = await service.make_plan(
        conn, LIVE_WITHOUT_LLM, "roofer", Area(lat=33.66, lng=-95.55, radius_km=5)
    )

    assert (stored.country, stored.plan.cities[0].name) == ("US", "Paris")


async def test_an_unloaded_gazetteer_says_how_to_load_it(conn: Conn) -> None:
    with pytest.raises(PlanningError, match="siteless gazetteer load"):
        await service.make_plan(conn, LIVE_WITHOUT_LLM, "plumber", "Laval")
