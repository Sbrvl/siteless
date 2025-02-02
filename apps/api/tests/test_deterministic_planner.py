from pathlib import Path

import pytest

from siteless.categories import normalise_category
from siteless.deterministic_planner import (
    DeterministicPlanner,
    local_name,
    locate_cities,
    plan_languages,
    plan_terms,
)
from siteless.gazetteer.geonames import CountryInfo, GeoCity
from siteless.gazetteer.store import MemoryGazetteer
from siteless.models import Area
from siteless.planner import City, PlanningError, SearchPlan

GAZETTEER = MemoryGazetteer.from_folder(Path(__file__).parent / "fixtures" / "gazetteer")
PLANNER = DeterministicPlanner(GAZETTEER)


async def plan(niche: str, where: str | Area, max_queries: int = 150) -> SearchPlan:
    return await PLANNER.plan(niche, where, max_queries=max_queries)


def texts(plan: SearchPlan) -> list[tuple[str, str]]:
    return [(term.text, term.language) for term in plan.sub_niches]


async def test_quebec_searches_in_french_then_english_across_the_metro() -> None:
    result = await plan("plombier", "Montréal")

    assert result.country == "CA"
    assert result.niche_en == "plumber"
    assert texts(result)[:3] == [("plombier", "fr"), ("plomberie", "fr"), ("débouchage", "fr")]
    assert {language for _, language in texts(result)} == {"fr", "en"}
    assert [(c.name, c.region) for c in result.cities] == [
        ("Montréal", "QC"),
        ("Laval", "QC"),
        ("Terrebonne", "QC"),
    ]
    assert result.usage.input_tokens == 0


async def test_a_niche_in_another_language_is_searched_in_the_local_one() -> None:
    result = await plan("Klempner", "Berlin")

    assert result.country == "DE"
    assert texts(result) == [
        ("Klempner", "de"),
        ("Sanitärinstallateur", "de"),
        ("Rohrreinigung", "de"),
    ]
    assert normalise_category([result.niche_en]) == "plumber"


async def test_japan_gets_japanese_terms_and_city_names() -> None:
    result = await plan("plumber", "Osaka")

    assert {language for _, language in texts(result)} == {"ja"}
    assert [c.name for c in result.cities] == ["大阪市", "堺市"]
    assert all(c.region == "" for c in result.cities)


async def test_saudi_arabia_gets_arabic_terms_and_names() -> None:
    result = await plan("electrician", "Riyadh")

    assert texts(result)[0] == ("كهربائي", "ar")
    assert result.cities[0].name == "الرياض"


async def test_catalonia_searches_in_spanish_and_catalan_without_repeats() -> None:
    result = await plan("electricista", "Barcelona")

    assert texts(result) == [
        ("electricista", "es"),
        ("instalador eléctrico", "es"),
        ("electricista urgente", "es"),
        ("instal·lador elèctric", "ca"),
        ("electricista urgent", "ca"),
    ]


async def test_cities_carry_gazetteer_coordinates_and_a_radius_from_population() -> None:
    city = (await plan("roofer", "Paris, Texas")).cities[0]

    assert (city.name, city.region, city.lat, city.lng) == ("Paris", "TX", 33.6609, -95.5555)
    assert city.radius_km is not None
    assert 3.0 <= city.radius_km <= 25.0


async def test_an_unknown_trade_is_searched_as_typed() -> None:
    result = await plan("quantum consultant", "Lisbon")

    assert texts(result) == [("quantum consultant", "pt")]
    assert result.niche_en == "quantum consultant"


async def test_a_narrower_trade_is_searched_as_typed_and_as_its_trade() -> None:
    result = await plan("emergency plumber", "Paris, Texas")

    assert texts(result) == [
        ("emergency plumber", "en"),
        ("plumber", "en"),
        ("drain cleaning", "en"),
        ("water heater repair", "en"),
    ]
    assert result.niche_en == "plumber"


async def test_the_query_cap_applies() -> None:
    result = await plan("plombier", "Montréal", max_queries=4)

    assert len(result.queries()) <= 4
    assert result.dropped


async def test_an_ambiguous_place_is_refused() -> None:
    with pytest.raises(PlanningError, match="Springfield"):
        await plan("plumber", "Springfield")


async def test_an_area_is_one_city_named_after_its_largest_town() -> None:
    area = Area(lat=45.48, lng=-75.70, radius_km=12)

    result = await plan("couvreur", area)

    assert result.area == area
    assert result.country == "CA"
    assert [(c.name, c.region, c.lat, c.lng, c.radius_km) for c in result.cities] == [
        ("Ottawa", "ON", 45.48, -75.70, 12.0)
    ]
    assert result.region == "Ottawa"
    # Languages come from the town nearest the centre: Gatineau, in Quebec.
    assert {language for _, language in texts(result)} == {"fr", "en"}
    assert {q.area for q in result.queries()} == {area}


async def test_an_area_at_sea_is_refused() -> None:
    with pytest.raises(PlanningError, match="search by place name"):
        await plan("plumber", Area(lat=0.0, lng=-30.0, radius_km=10))


def test_plan_languages_fall_back_to_english_without_a_dictionary_language() -> None:
    china = CountryInfo("CN", "CHN", "China", ("zh", "yue"))
    norway = CountryInfo("NO", "NOR", "Norway", ("nb", "nn", "se"))
    belgium = CountryInfo("BE", "BEL", "Belgium", ("nl", "fr", "de"))

    assert plan_languages(china, None) == ["en"]
    assert plan_languages(norway, "12") == ["no"]
    assert plan_languages(belgium, "VLG") == ["nl"]
    assert plan_languages(belgium, "BRU") == ["fr", "nl"]


def test_plan_terms_tag_an_unknown_niche_with_the_first_language() -> None:
    terms, niche_en = plan_terms("  zorbing  ", ["fr", "en"])

    assert [(t.text, t.language) for t in terms] == [("zorbing", "fr")]
    assert niche_en == "zorbing"


async def test_local_name_keeps_the_gazetteer_name_in_latin_scripts() -> None:
    lisbon = (await GAZETTEER.cities_named("lisbon"))[0]

    assert local_name(lisbon, "pt") == "Lisbon"
    assert local_name(lisbon, "ja") == "Lisbon"


def city_with(name: str, *alternates: str) -> GeoCity:
    return GeoCity(1, name, name, alternates, "JP", "40", 0.0, 0.0, 1_000_000, "PPLA")


@pytest.mark.parametrize(
    ("alternates", "language", "expected"),
    [
        # 东京 is Chinese; Japanese writes the metropolis 東京都, whose stem 東京 is listed too.
        (("توكيو", "东京", "東京", "東京都"), "ja", "東京都"),
        # 横滨市 is the simplified spelling: its stem is not listed on its own.
        (("横浜", "横浜市", "横滨市", "ヨコハマ"), "ja", "横浜市"),
        # Only Chinese and kana spellings: no Japanese address form, so the GeoNames name.
        (("东京", "トウキョウ"), "ja", "Tokyo"),
        # Persian and Kurdish spellings are left out; the one name with the article is Arabic.
        (("توکیو", "الرياض", "رياض", "ڕیاز"), "ar", "الرياض"),
        # Several Arabic spellings and none with the article: do not guess.
        (("ترابلس", "طرابلس", "طَرَابُلُس"), "ar", "Tokyo"),
        (("ئوساكا", "اوزاکا"), "ar", "Tokyo"),
    ],
)
def test_local_name_uses_a_script_name_only_when_it_is_that_language(
    alternates: tuple[str, ...], language: str, expected: str
) -> None:
    assert local_name(city_with("Tokyo", *alternates), language) == expected


async def test_an_area_without_a_town_inside_says_which_town_it_is_near() -> None:
    result = await plan("plombier", Area(lat=45.70, lng=-73.80, radius_km=2))

    assert result.cities[0].name == "Near Terrebonne"


def unplaced(country: str, *cities: City) -> SearchPlan:
    return SearchPlan(
        niche="plumber", region="x", country=country, sub_niches=[], cities=list(cities), dropped=[]
    )


async def test_cities_a_model_left_unplaced_get_the_gazetteer_centre_and_radius() -> None:
    placed = City(name="Ottawa", region="ON", lat=45.4, lng=-75.7, radius_km=9)
    result = await locate_cities(unplaced("CA", City(name="laval", region="QC"), placed), GAZETTEER)

    laval, ottawa = result.cities
    assert (laval.name, laval.lat, laval.lng) == ("laval", 45.5695, -73.692)
    assert laval.radius_km is not None
    assert 3.0 <= laval.radius_km <= 25.0
    assert ottawa == placed


async def test_a_city_is_placed_only_when_the_gazetteer_is_sure_which_one() -> None:
    region_known = City(name="Springfield", region="MO")
    region_unknown = City(name="Springfield", region="")
    abroad = City(name="Laval", region="")

    result = await locate_cities(unplaced("US", region_known, region_unknown, abroad), GAZETTEER)

    assert result.cities[0].lat is not None
    assert [city.lat for city in result.cities[1:]] == [None, None]


async def test_a_stated_region_is_never_overruled() -> None:
    # Laval is in Quebec: "Laval, ON" stays unplaced; the region's name works like its code.
    wrong = City(name="Laval", region="ON")
    named = City(name="Laval", region="Quebec")

    result = await locate_cities(unplaced("CA", wrong, named), GAZETTEER)

    assert [city.lat for city in result.cities] == [None, 45.5695]
