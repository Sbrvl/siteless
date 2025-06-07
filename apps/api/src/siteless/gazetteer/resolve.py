"""Read where a person wants to search: typed text or a circle on the map, to a country and cities.

A typed place is a city ("Laval, QC", "Lisbon"), a first-level region ("Ontario") or a country
("Japan"). A city brings the smaller towns in its orbit, so "Montréal" also searches Laval and
Longueuil; a region or a country brings its largest cities. A name shared by places of similar
size ("Springfield") is refused with the choices, as decision D17 asks.
"""

import math
import re
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cache

import phonenumbers
from phonenumbers import geocoder

from siteless.countries import country_code
from siteless.gazetteer.geonames import AdminRegion, CountryInfo, GeoCity, name_key
from siteless.gazetteer.store import Gazetteer
from siteless.geo import Point, distance_km
from siteless.planner import PlanningError

MAX_CITIES = 6
# The most populous place with a name is the one meant when it is this many times larger than
# the next one elsewhere: Paris, France (2.1M) over Paris, Texas (25k), Barcelona, Spain (1.7M)
# over Barcelona, Venezuela (0.8M); not Springfield (170k against 154k).
DOMINANCE = 2.0
# Entries closer than this are one place listed twice (a city and its centre), not rivals.
SAME_PLACE_KM = 50.0
# Built-up density used to turn a population into the radius a city's searches cover.
PEOPLE_PER_KM2 = 2000.0
MIN_RADIUS_KM, MAX_RADIUS_KM = 1.0, 50.0
# A planned city's search circle: OpenStreetMap maps few businesses per town, so even a small
# one gets 3 km; past 25 km one Overpass query gets slow, and the neighbours cover the rest.
MIN_SEARCH_RADIUS_KM, MAX_SEARCH_RADIUS_KM = 3.0, 25.0
CORE_SHARE = 0.5
# How far from a city its neighbouring towns are looked for: 3 radii, within these bounds.
MIN_REACH_KM, MAX_REACH_KM = 15.0, 40.0
# An area with no town inside is named after the nearest one up to this far away.
AREA_NAMING_KM = 100.0
FUZZY_CANDIDATES = 10
# A city holding this share of its region's largest cities' people is a city-state (Berlin,
# Mexico City), whose suburbs lie in the next region; other cities keep to their own region,
# so Gatineau (Quebec) does not take Ottawa's suburbs (Ontario).
CITY_STATE_SHARE = 0.6
# A district such as "Lyon 03" or Kreuzberg: found by name, but a city's search already covers it.
PART_OF_A_CITY = "PPLX"
_DIGIT = re.compile(r"\d")
# Languages whose country names phonenumbers knows, for hints such as "Berlin, Deutschland".
_HINT_LANGUAGES = ("fr", "de", "es", "pt", "it", "nl", "pl", "sv", "fi", "ja", "ca")

# GeoNames uses FIPS numbers for these countries' divisions; local addresses use these codes.
# The United States' GeoNames codes already are the postal ones (TX).
_REGION_CODES = {
    "CA": {"01": "AB", "02": "BC", "03": "MB", "04": "NB", "05": "NL", "07": "NS", "08": "ON",
           "09": "PE", "10": "QC", "11": "SK", "12": "YT", "13": "NT", "14": "NU"},
    "AU": {"01": "ACT", "02": "NSW", "03": "NT", "04": "QLD", "05": "SA", "06": "TAS",
           "07": "VIC", "08": "WA"},
    "BR": {"01": "AC", "02": "AL", "03": "AP", "04": "AM", "05": "BA", "06": "CE", "07": "DF",
           "08": "ES", "11": "MS", "13": "MA", "14": "MT", "15": "MG", "16": "PA", "17": "PB",
           "18": "PR", "20": "PI", "21": "RJ", "22": "RN", "23": "RS", "24": "RO", "25": "RR",
           "26": "SC", "27": "SP", "28": "SE", "29": "GO", "30": "PE", "31": "TO"},
}  # fmt: skip

type Division = tuple[str, str | None]  # (country, admin1 code or None for the whole country)


@dataclass(frozen=True, slots=True)
class Resolved:
    country: CountryInfo
    # The first-level division the place is in; None for a whole country.
    admin1: str | None
    # The place's own city first, then its neighbours; or a region's largest cities.
    cities: tuple[GeoCity, ...]


def city_radius_km(population: int) -> float:
    """The radius of a disc holding the population at a typical built-up density."""
    radius = math.sqrt(population / (math.pi * PEOPLE_PER_KM2))
    return min(max(radius, MIN_RADIUS_KM), MAX_RADIUS_KM)


def search_radius_km(population: int) -> float:
    """The radius a planned city's searches cover, rounded to 100 m."""
    radius = min(max(city_radius_km(population), MIN_SEARCH_RADIUS_KM), MAX_SEARCH_RADIUS_KM)
    return round(radius, 1)


def region_code(city: GeoCity) -> str:
    """The state or province as local addresses write it (QC, NSW, TX), or empty."""
    if city.country == "US":
        return city.admin1
    return _REGION_CODES.get(city.country, {}).get(city.admin1, "")


async def resolve_where(text: str, gazetteer: Gazetteer) -> Resolved:
    """The place typed: "Laval, QC", "Paris, Texas", "Lisbon", "Ontario" or "Japan"."""
    name, hint_texts = _split(text)
    countries = {country.code: country for country in await gazetteer.countries()}
    regions = await gazetteer.admin_regions()
    hints = [_read_hint(hint, countries.values(), regions) for hint in hint_texts]
    key = name_key(name)
    named = _own_names_first(key, await gazetteer.cities_named(key))
    country = None if hints else _country_named(key, countries.values())
    # A country's own name or code wins ("Mexico"); a translated one yields to a city that is
    # called it ("Granada" the Spanish city, not Grenada).
    if country is not None and (key in _own_country_keys(country) or not _called(key, named)):
        return await _region(gazetteer, country, None)
    cities = _inside(named, hints)
    divisions = [r for r in regions if key in _region_keys(r) and _within(_division(r), hints)]
    region = await _division_meant(text, gazetteer, countries, divisions, cities)
    if region is not None:
        return region
    cities = cities or _inside(await gazetteer.cities_like(key, limit=FUZZY_CANDIDATES), hints)
    if not cities:
        msg = (
            f"No city, region or country called {text!r} among the places siteless knows "
            "(cities of more than 15,000 people); try the nearest larger town, or set "
            "LLM_API_KEY to plan with a model"
        )
        raise PlanningError(msg)
    city = _city_meant(text, cities)
    largest = await gazetteer.largest_cities(city.country, city.admin1, limit=MAX_CITIES)
    city_state = city.population >= CITY_STATE_SHARE * sum(c.population for c in largest)
    neighbours = await _with_neighbours(gazetteer, city, cross_region=city_state)
    return Resolved(countries[city.country], city.admin1, neighbours)


def _called(key: str, cities: list[GeoCity]) -> list[GeoCity]:
    """The cities whose own name, not an alternate one, is key."""
    return [c for c in cities if key in {name_key(c.name), name_key(c.ascii_name)}]


def _own_names_first(key: str, cities: list[GeoCity]) -> list[GeoCity]:
    """The cities called key, or, when none is, those carrying it as an alternate name: Hong Kong
    lists "Victoria", but Victoria, BC is called that; Lisbon is the only city listing "Lisboa"."""
    return _called(key, cities) or cities


def _own_country_keys(country: CountryInfo) -> set[str]:
    return {country.code.casefold(), country.iso3.casefold(), name_key(country.name)}


def _split(text: str) -> tuple[str, list[str]]:
    """The place's name and the hints after it: "Paris, TX, USA" -> ("Paris", ["TX", "USA"])."""
    if _DIGIT.search(text):
        msg = (
            f"{text!r} looks like a postal code or an address; type a city, region or country "
            "instead, or set LLM_API_KEY to plan with a model, which reads them"
        )
        raise PlanningError(msg)
    parts = [part.strip() for part in text.split(",") if part.strip()]
    if not parts:
        raise PlanningError("Type a city, region or country to search in")
    return parts[0], parts[1:]


async def resolve_area(point: Point, radius_km: float, gazetteer: Gazetteer) -> Resolved:
    """A circle on the map: the country of the town nearest its centre, and the towns inside,
    most populous first, or the nearest town when none is inside."""
    # Read first, so an unloaded gazetteer says so instead of "no town within 100 km".
    countries = {country.code: country for country in await gazetteer.countries()}
    inside = await gazetteer.cities_near(point, radius_km, limit=100)
    around = inside or await gazetteer.cities_near(point, AREA_NAMING_KM, limit=100)
    if not around:
        msg = (
            f"No town within {AREA_NAMING_KM:.0f} km of {point[0]:.4f}, {point[1]:.4f}; move the "
            "area over a populated place, or search by place name"
        )
        raise PlanningError(msg)
    nearest = min(around, key=lambda c: distance_km(point, (c.lat, c.lng)))
    same_country = [c for c in inside if c.country == nearest.country] or [nearest]
    return Resolved(countries[nearest.country], nearest.admin1, tuple(same_country[:MAX_CITIES]))


def _read_hint(
    hint: str, countries: Iterable[CountryInfo], regions: list[AdminRegion]
) -> list[Division]:
    """The divisions a hint such as "QC", "Texas", "USA" or "Deutschland" can mean."""
    key = name_key(hint)
    country = _country_named(key, countries)
    matches: list[Division] = [(country.code, None)] if country is not None else []
    matches += [_division(r) for r in regions if key in _region_keys(r)]
    if not matches:
        msg = (
            f"Could not read {hint!r} as a country, state or province; write the place like "
            "'Laval, QC' or 'Lyon, France'"
        )
        raise PlanningError(msg)
    return matches


def _country_named(key: str, countries: Iterable[CountryInfo]) -> CountryInfo | None:
    code = country_code(key)
    for country in countries:
        names = {country.iso3.casefold(), *map(name_key, _country_names(country))}
        if country.code == code or key in names:
            return country
    return None


def _country_names(country: CountryInfo) -> tuple[str, ...]:
    return (country.name, *_translated_country_names(country.code))


@cache
def _translated_country_names(code: str) -> tuple[str, ...]:
    example = phonenumbers.example_number(code)
    if example is None:
        return ()
    names = (geocoder.country_name_for_number(example, lang) for lang in _HINT_LANGUAGES)
    return tuple(name for name in names if name)


def _region_keys(region: AdminRegion) -> set[str]:
    code = _REGION_CODES.get(region.country, {}).get(region.code)
    us_code = region.code if region.country == "US" else None
    return {name_key(n) for n in (region.name, region.ascii_name, code, us_code) if n}


def _division(region: AdminRegion) -> Division:
    return (region.country, region.code)


def _within(division: Division, hints: list[list[Division]]) -> bool:
    """Whether a city's or region's division fits every hint."""
    country, admin1 = division
    return all(
        any(country == c and (a is None or a == admin1) for c, a in options) for options in hints
    )


def _inside(cities: list[GeoCity], hints: list[list[Division]]) -> list[GeoCity]:
    return [city for city in cities if _within((city.country, city.admin1), hints)]


async def _division_meant(
    text: str,
    gazetteer: Gazetteer,
    countries: dict[str, CountryInfo],
    divisions: list[AdminRegion],
    cities: list[GeoCity],
) -> Resolved | None:
    """The region a name means, when it is not just the region a city of that name is in
    ("Québec") and the region outweighs the city: Ontario the province, not the Californian
    city; Manchester the English city, not the Jamaican parish."""
    if any((c.country, c.admin1) == _division(d) for c in cities for d in divisions):
        return None
    sized = []
    for division in divisions:
        largest = await gazetteer.largest_cities(division.country, division.code, limit=MAX_CITIES)
        population = sum(city.population for city in largest)
        if population:
            label = f"{division.name}, {division.country}"
            resolved = Resolved(countries[division.country], division.code, tuple(largest))
            sized.append((population, label, resolved))
    sized.sort(key=lambda entry: -entry[0])
    if not sized or (cities and sized[0][0] < DOMINANCE * cities[0].population):
        return None
    _refuse_unless_dominant(text, [(population, label) for population, label, _ in sized])
    return sized[0][2]


def _city_meant(text: str, cities: list[GeoCity]) -> GeoCity:
    """The most populous city of that name, unless another far from it is of similar size."""
    top = cities[0]
    rivals = [
        c for c in cities[1:] if distance_km((c.lat, c.lng), (top.lat, top.lng)) > SAME_PLACE_KM
    ]
    _refuse_unless_dominant(text, [(c.population, _label(c)) for c in [top, *rivals]])
    return top


def _refuse_unless_dominant(text: str, places: list[tuple[int, str]]) -> None:
    """Refuse when the most populous of several places is not DOMINANCE times the next."""
    if len(places) > 1 and places[0][0] < DOMINANCE * places[1][0]:
        choices = [label for _, label in places[:4]]
        msg = (
            f"{text!r} could be {'; '.join(choices)}; add the state, province or country, "
            f"e.g. '{choices[0]}'"
        )
        raise PlanningError(msg)


def _label(city: GeoCity) -> str:
    region = region_code(city)
    return f"{city.name}, {region}, {city.country}" if region else f"{city.name}, {city.country}"


async def _with_neighbours(
    gazetteer: Gazetteer, city: GeoCity, *, cross_region: bool
) -> tuple[GeoCity, ...]:
    """The city and the smaller towns of its region, outside its core, whose nearest
    larger place it is.

    A city that is its own region (Berlin, Mexico City) takes towns from the next one too.
    Districts of a city are left out: searching the city covers them."""
    reach = min(max(3 * city_radius_km(city.population), MIN_REACH_KM), MAX_REACH_KM)
    # A place whose centre is in the core of the city's own search circle (an arrondissement, a
    # ward, a borough, whatever its feature code) repeats the city's search. Towns in the outer
    # half (Laval, Longueuil) are separate municipalities that a search by name does not cover.
    core = CORE_SHARE * search_radius_km(city.population)
    around = await gazetteer.cities_near((city.lat, city.lng), reach, limit=200)
    anchors = [c for c in around if c.population >= city.population] or [city]
    neighbours = [
        c
        for c in around
        if c.country == city.country
        and (cross_region or c.admin1 == city.admin1)
        and c.feature_code != PART_OF_A_CITY
        and distance_km((c.lat, c.lng), (city.lat, city.lng)) > core
        and c.population < city.population
        and _nearest(c, anchors).geoname_id == city.geoname_id
    ]
    return (city, *neighbours[: MAX_CITIES - 1])


def _nearest(city: GeoCity, anchors: list[GeoCity]) -> GeoCity:
    return min(anchors, key=lambda a: distance_km((city.lat, city.lng), (a.lat, a.lng)))


async def _region(gazetteer: Gazetteer, country: CountryInfo, admin1: str | None) -> Resolved:
    cities = await gazetteer.largest_cities(country.code, admin1, limit=MAX_CITIES)
    if not cities:
        where = f"{country.name}" if admin1 is None else f"that region of {country.name}"
        msg = f"siteless knows no city of more than 15,000 people in {where}; name a town"
        raise PlanningError(msg)
    return Resolved(country, admin1, tuple(cities))
