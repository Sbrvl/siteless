from pathlib import Path

import pytest

from siteless.gazetteer.geonames import (
    AdminRegion,
    CountryInfo,
    GeoNamesFormatError,
    city_keys,
    name_key,
    parse_admin_regions,
    parse_cities,
    parse_countries,
)

FIXTURES = Path(__file__).parent / "fixtures" / "gazetteer"


def lines(name: str) -> list[str]:
    return (FIXTURES / name).read_text(encoding="utf-8").splitlines()


def test_parse_cities_reads_every_column_the_planner_uses() -> None:
    cities = list(parse_cities(lines("cities15000.txt")))

    montreal = cities[0]
    assert len(cities) == 30
    assert montreal.geoname_id == 101
    assert montreal.name == "Montréal"
    assert montreal.ascii_name == "Montreal"
    assert montreal.alternate_names == ("Montreal", "Montréal", "Monreal", "MTL")
    assert (montreal.country, montreal.admin1) == ("CA", "10")
    assert (montreal.lat, montreal.lng) == (45.5088, -73.5878)
    assert montreal.population == 1762949


def test_a_city_without_alternate_names_has_none() -> None:
    longueuil = next(c for c in parse_cities(lines("cities15000.txt")) if c.name == "Longueuil")

    assert longueuil.alternate_names == ()


def test_parse_cities_names_the_line_of_a_malformed_row() -> None:
    columns = ["1", "Nowhere", "Nowhere", "", "north", "0", "P", "PPL", "CA", "", "10"]
    row = "\t".join([*columns, "", "", "", "100", "", "", "UTC", "2026-01-01"])

    with pytest.raises(GeoNamesFormatError, match="line 2"):
        list(parse_cities([lines("cities15000.txt")[0], row]))


def test_parse_cities_refuses_a_row_with_missing_columns() -> None:
    with pytest.raises(GeoNamesFormatError, match="19 columns"):
        list(parse_cities(["1\tNowhere"]))


def test_parse_countries_skips_comments_and_keeps_primary_language_subtags_in_order() -> None:
    countries = {c.code: c for c in parse_countries(lines("countryInfo.txt"))}

    assert countries["CA"] == CountryInfo(
        code="CA", iso3="CAN", name="Canada", languages=("en", "fr", "iu")
    )
    assert countries["US"].languages == ("en", "es", "haw", "fr")
    assert len(countries) == 12


def test_parse_admin_regions_splits_the_country_from_the_code() -> None:
    regions = list(parse_admin_regions(lines("admin1CodesASCII.txt")))

    assert regions[0] == AdminRegion(country="CA", code="10", name="Quebec", ascii_name="Quebec")
    assert AdminRegion("FR", "11", "Île-de-France", "Ile-de-France") in regions


@pytest.mark.parametrize(
    ("typed", "key"),
    [
        ("Montréal", "montreal"),
        ("  QUEBEC   City ", "quebec city"),
        ("Saint-Jérôme", "saint jerome"),
        ("L'Hospitalet de Llobregat", "l hospitalet de llobregat"),
        ("St. John's", "st john s"),
        ("大阪市", "大阪市"),
    ],
)
def test_name_key_ignores_case_accents_and_punctuation(typed: str, key: str) -> None:
    assert name_key(typed) == key


def test_city_keys_cover_the_name_the_ascii_name_and_every_alternate_once() -> None:
    quebec = next(c for c in parse_cities(lines("cities15000.txt")) if c.geoname_id == 107)

    assert city_keys(quebec) == {"quebec", "quebec city", "ville de quebec"}
