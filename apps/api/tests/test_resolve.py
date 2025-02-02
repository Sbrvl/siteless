from pathlib import Path

import pytest

from siteless.gazetteer.resolve import (
    Resolved,
    city_radius_km,
    region_code,
    resolve_area,
    resolve_where,
    search_radius_km,
)
from siteless.gazetteer.store import MemoryGazetteer
from siteless.planner import PlanningError

GAZETTEER = MemoryGazetteer.from_folder(Path(__file__).parent / "fixtures" / "gazetteer")


async def where(text: str) -> Resolved:
    return await resolve_where(text, GAZETTEER)


def names(resolved: Resolved) -> list[str]:
    return [city.name for city in resolved.cities]


@pytest.mark.parametrize(
    ("text", "country", "first"),
    [
        ("Laval", "CA", 102),
        ("Laval, QC", "CA", 102),
        ("laval, quebec", "CA", 102),
        ("Laval, France", "FR", 201),
        ("Laval, FR", "FR", 201),
        ("Paris", "FR", 202),
        ("Paris, Texas", "US", 301),
        ("Paris, TX, USA", "US", 301),
        ("Springfield, MO", "US", 303),
        ("Lisbon", "PT", 501),
        ("Lisboa", "PT", 501),
        ("Ciudad de México", "MX", 1001),
        ("大阪市", "JP", 401),
        ("Montral", "CA", 101),
        ("Berlin, Deutschland", "DE", 601),
    ],
)
async def test_a_city_resolves_to_its_country_with_the_country_hint(
    text: str, country: str, first: int
) -> None:
    resolved = await where(text)

    assert resolved.country.code == country
    assert resolved.cities[0].geoname_id == first


async def test_a_city_brings_its_smaller_neighbours_in_its_orbit() -> None:
    # Longueuil (5.9 km) lies in the core of Montréal's 16.8 km search circle; Laval (10 km) and
    # Terrebonne do not.
    assert names(await where("Montréal")) == ["Montréal", "Laval", "Terrebonne"]
    # Lévis faces Québec across the river, in the core of its circle.
    assert names(await where("Québec")) == ["Québec"]
    assert (await where("Québec")).admin1 == "10"


async def test_districts_are_found_by_name_but_not_added_as_neighbours() -> None:
    assert names(await where("Plateau")) == ["Le Plateau-Mont-Royal"]
    assert "Le Plateau-Mont-Royal" not in names(await where("Montréal"))


async def test_places_inside_the_city_search_circle_are_not_searched_again() -> None:
    # An arrondissement coded as an ordinary place (PPL) is still in the core of Paris's circle.
    assert names(await where("Paris")) == ["Paris", "Marne La Vallée"]


async def test_a_city_beats_a_translated_country_name() -> None:
    # Granada is Grenada in Spanish; the city in Spain has 2.6 times the people of Nicaragua's.
    resolved = await where("Granada")
    assert (resolved.country.code, resolved.cities[0].name) == ("ES", "Granada")
    assert (await where("Grenada")).country.code == "GD"


async def test_a_name_a_city_only_carries_as_an_alternate_counts_less() -> None:
    # Hong Kong lists "Victoria" among its alternate names; cities called Victoria come first.
    resolved = await where("Victoria")
    assert (resolved.country.code, resolved.cities[0].name) == ("CA", "Victoria")
    assert (await where("Lisboa")).cities[0].name == "Lisbon"


async def test_a_bigger_neighbour_and_its_suburbs_stay_out() -> None:
    # Ottawa is larger, and Nepean is closer to Ottawa than to Gatineau.
    assert names(await where("Gatineau")) == ["Gatineau"]


async def test_neighbours_across_a_state_line_are_kept() -> None:
    assert names(await where("Berlin")) == ["Berlin", "Potsdam"]


@pytest.mark.parametrize("text", ["Springfield", "Springfield, USA", "Cambridge"])
async def test_a_name_shared_by_places_of_similar_size_is_refused_with_choices(text: str) -> None:
    with pytest.raises(PlanningError, match="add the state, province or country") as error:
        await where(text)

    assert "Springfield, MO, US" in str(error.value) or "Cambridge" in str(error.value)


async def test_a_city_outweighs_a_small_region_of_the_same_name() -> None:
    manchester = await where("Manchester")

    assert (manchester.country.code, names(manchester)) == ("GB", ["Manchester"])
    assert (await where("Manchester, Jamaica")).country.code == "JM"


async def test_a_region_resolves_to_its_largest_cities() -> None:
    ontario = await where("Ontario")

    assert (ontario.country.code, ontario.admin1) == ("CA", "08")
    assert names(ontario) == ["Toronto", "Ottawa", "Mississauga", "Nepean"]


async def test_a_country_resolves_to_its_largest_cities() -> None:
    japan = await where("Japan")

    assert (japan.country.code, japan.admin1) == ("JP", None)
    assert names(japan) == ["Ōsaka", "Sakai"]


async def test_a_state_named_with_its_country() -> None:
    assert names(await where("Texas, USA")) == ["Victoria", "Paris"]


@pytest.mark.parametrize("text", ["75011", "H2X 1Y4", "75011 Paris"])
async def test_postal_codes_need_the_model_planner(text: str) -> None:
    with pytest.raises(PlanningError, match="LLM_API_KEY"):
        await where(text)


async def test_an_unknown_place_says_what_the_gazetteer_holds() -> None:
    with pytest.raises(PlanningError, match="15,000 people"):
        await where("Atlantis")


async def test_an_unreadable_hint_says_how_to_write_it() -> None:
    with pytest.raises(PlanningError, match=r"'Narnia'.*'Laval, QC'"):
        await where("Laval, Narnia")


async def test_blank_text_is_refused() -> None:
    with pytest.raises(PlanningError, match="Type a city"):
        await where("  ,  ")


async def test_an_area_takes_the_country_of_the_town_nearest_its_centre() -> None:
    resolved = await resolve_area((45.48, -75.70), 12.0, GAZETTEER)

    assert resolved.country.code == "CA"
    assert resolved.admin1 == "10"
    assert names(resolved) == ["Ottawa", "Gatineau"]


async def test_an_area_with_no_town_inside_is_named_after_the_nearest() -> None:
    resolved = await resolve_area((45.70, -73.80), 2.0, GAZETTEER)

    assert names(resolved) == ["Terrebonne"]


async def test_an_area_far_from_any_town_is_refused() -> None:
    with pytest.raises(PlanningError, match="search by place name"):
        await resolve_area((0.0, -30.0), 10.0, GAZETTEER)


def test_city_radius_grows_with_population_within_bounds() -> None:
    assert city_radius_km(1_762_949) == pytest.approx(16.75, abs=0.05)
    assert city_radius_km(100) == 1.0
    assert city_radius_km(50_000_000) == 50.0


def test_search_radius_covers_a_small_town_and_bounds_a_metropolis() -> None:
    # OpenStreetMap maps few businesses per town: a 15,000-person town still gets 3 km.
    assert search_radius_km(15_000) == 3.0
    assert search_radius_km(1_762_949) == pytest.approx(16.8)
    # One Overpass query over a whole megacity is slow; its neighbours cover the rest.
    assert search_radius_km(9_000_000) == 25.0


async def test_region_codes_are_the_ones_local_addresses_use() -> None:
    cities = [(await where(text)).cities[0] for text in ("Montréal", "Paris, Texas", "Osaka")]

    assert [region_code(city) for city in cities] == ["QC", "TX", ""]
