"""Both gazetteer stores answer lookups alike: Postgres (the app) and memory (evals)."""

from pathlib import Path

import pytest

from siteless.db.pool import Conn
from siteless.gazetteer.geonames import (
    AdminRegion,
    CountryInfo,
    GeoCity,
    parse_admin_regions,
    parse_cities,
    parse_countries,
)
from siteless.gazetteer.pg import (
    GazetteerNotLoadedError,
    PgGazetteer,
    SourceFile,
    loaded_sources,
    replace_gazetteer,
)
from siteless.gazetteer.store import Gazetteer, MemoryGazetteer

FIXTURES = Path(__file__).parents[1] / "fixtures" / "gazetteer"
SOURCES = (
    SourceFile("cities15000.zip", "a" * 64),
    SourceFile("countryInfo.txt", "b" * 64),
    SourceFile("admin1CodesASCII.txt", "c" * 64),
)


def read(name: str) -> list[str]:
    return (FIXTURES / name).read_text(encoding="utf-8").splitlines()


async def load_fixture(conn: Conn) -> tuple[int, int, int]:
    return await replace_gazetteer(
        conn,
        cities=parse_cities(read("cities15000.txt")),
        countries=parse_countries(read("countryInfo.txt")),
        regions=parse_admin_regions(read("admin1CodesASCII.txt")),
        sources=SOURCES,
    )


@pytest.fixture(params=["memory", "postgres"])
async def gazetteer(request: pytest.FixtureRequest, conn: Conn) -> Gazetteer:
    if request.param == "memory":
        return MemoryGazetteer.from_folder(FIXTURES)
    await load_fixture(conn)
    return PgGazetteer(conn)


def ids(cities: list[GeoCity]) -> list[int]:
    return [city.geoname_id for city in cities]


async def test_cities_named_matches_any_name_most_populous_first(gazetteer: Gazetteer) -> None:
    assert ids(await gazetteer.cities_named("laval")) == [102, 201]
    assert ids(await gazetteer.cities_named("quebec city")) == [107]
    assert ids(await gazetteer.cities_named("大阪市")) == [401]
    assert await gazetteer.cities_named("atlantis") == []


async def test_cities_like_finds_misspelt_names_best_match_first(gazetteer: Gazetteer) -> None:
    assert ids(await gazetteer.cities_like("montral", limit=3))[:1] == [101]
    assert await gazetteer.cities_like("zzzz", limit=3) == []


async def test_cities_near_keeps_the_circle_most_populous_first(gazetteer: Gazetteer) -> None:
    near_gatineau = await gazetteer.cities_near((45.4771, -75.7016), 12.0, limit=10)

    assert ids(near_gatineau) == [105, 104]
    assert ids(await gazetteer.cities_near((45.4771, -75.7016), 20.0, limit=2)) == [105, 104]
    assert ids(await gazetteer.cities_near((45.4771, -75.7016), 20.0, limit=10)) == [105, 104, 106]


async def test_largest_cities_of_a_country_or_a_division(gazetteer: Gazetteer) -> None:
    assert ids(await gazetteer.largest_cities("CA", None, limit=3)) == [109, 101, 105]
    assert ids(await gazetteer.largest_cities("CA", "10", limit=2)) == [101, 107]


async def test_countries_and_regions(gazetteer: Gazetteer) -> None:
    countries = await gazetteer.countries()
    regions = await gazetteer.admin_regions()

    assert CountryInfo("JP", "JPN", "Japan", ("ja",)) in countries
    assert AdminRegion("US", "TX", "Texas", "Texas") in regions
    assert len(regions) == 20


async def test_a_load_replaces_everything_and_records_its_sources(conn: Conn) -> None:
    assert await load_fixture(conn) == (33, 13, 20)
    assert await load_fixture(conn) == (33, 13, 20)

    assert await loaded_sources(conn) == sorted(SOURCES, key=lambda source: source.name)
    cursor = await conn.execute("SELECT count(*) FROM gazetteer_cities")
    assert await cursor.fetchone() == (33,)


async def test_an_empty_gazetteer_says_how_to_load_it(conn: Conn) -> None:
    with pytest.raises(GazetteerNotLoadedError, match="siteless gazetteer load"):
        await PgGazetteer(conn).countries()
