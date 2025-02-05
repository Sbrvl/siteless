"""The GeoNames records the gazetteer keeps, parsed from the tab-separated dump files.

Format: https://download.geonames.org/export/dump/readme.txt (CC-BY 4.0, GeoNames).
"""

import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass

from siteless.planner import term_key

CITY_COLUMNS = 19
# Hyphens, straight and curly apostrophes, full stops.
_PUNCTUATION = re.compile("[-'\u2019.]")


class GeoNamesFormatError(ValueError):
    """A dump file is not in the format GeoNames documents."""


@dataclass(frozen=True, slots=True)
class GeoCity:
    geoname_id: int
    name: str
    ascii_name: str
    alternate_names: tuple[str, ...]
    country: str
    # GeoNames' first-level division code: FIPS for most countries ("10" is Quebec), ISO for a few.
    admin1: str
    lat: float
    lng: float
    population: int
    # PPL a populated place, PPLA a seat of a division, PPLC a capital, PPLX a part of a city.
    feature_code: str


@dataclass(frozen=True, slots=True)
class CountryInfo:
    code: str
    iso3: str
    name: str
    # Primary language subtags, most spoken first, as GeoNames lists them ("en", "fr", "iu").
    languages: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class AdminRegion:
    country: str
    code: str
    name: str
    ascii_name: str


def name_key(text: str) -> str:
    """Compare place names ignoring case, accents, hyphens, apostrophes and full stops."""
    return term_key(_PUNCTUATION.sub(" ", text))


def city_keys(city: GeoCity) -> set[str]:
    names = (city.name, city.ascii_name, *city.alternate_names)
    return {key for key in map(name_key, names) if key}


def parse_cities(lines: Iterable[str]) -> Iterator[GeoCity]:
    """Rows of cities15000.txt (the 'geoname' table)."""
    for number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        columns = line.rstrip("\n").split("\t")
        if len(columns) != CITY_COLUMNS:
            msg = f"line {number}: expected {CITY_COLUMNS} columns, found {len(columns)}"
            raise GeoNamesFormatError(msg)
        try:
            yield GeoCity(
                geoname_id=int(columns[0]),
                name=columns[1],
                ascii_name=columns[2],
                alternate_names=tuple(name for name in columns[3].split(",") if name),
                country=columns[8],
                admin1=columns[10],
                lat=float(columns[4]),
                lng=float(columns[5]),
                population=int(columns[14] or 0),
                feature_code=columns[7],
            )
        except ValueError as exc:
            msg = f"line {number}: {exc}"
            raise GeoNamesFormatError(msg) from exc


def parse_countries(lines: Iterable[str]) -> Iterator[CountryInfo]:
    """Rows of countryInfo.txt; lines starting with # are comments."""
    for number, line in enumerate(lines, start=1):
        if not line.strip() or line.startswith("#"):
            continue
        columns = line.rstrip("\n").split("\t")
        if len(columns) < 16:
            msg = f"line {number}: expected at least 16 columns, found {len(columns)}"
            raise GeoNamesFormatError(msg)
        yield CountryInfo(
            code=columns[0],
            iso3=columns[1],
            name=columns[4],
            languages=_primary_languages(columns[15]),
        )


def parse_admin_regions(lines: Iterable[str]) -> Iterator[AdminRegion]:
    """Rows of admin1CodesASCII.txt: "CA.10<tab>Quebec<tab>Quebec<tab>6115047"."""
    for number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        columns = line.rstrip("\n").split("\t")
        if len(columns) < 3 or "." not in columns[0]:
            msg = f"line {number}: expected 'CC.code<tab>name<tab>ascii name'"
            raise GeoNamesFormatError(msg)
        country, code = columns[0].split(".", 1)
        yield AdminRegion(country=country, code=code, name=columns[1], ascii_name=columns[2])


def _primary_languages(field: str) -> tuple[str, ...]:
    """Turn "en-CA,fr-CA,iu" into ("en", "fr", "iu"), without repeats."""
    subtags = (tag.split("-")[0].strip().lower() for tag in field.split(","))
    return tuple(dict.fromkeys(tag for tag in subtags if tag))
