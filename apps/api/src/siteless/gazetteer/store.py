"""Where gazetteer records come from: Postgres in the app (pg.py), memory in evals and tests."""

import re
from collections import defaultdict
from collections.abc import Iterable
from pathlib import Path
from typing import Protocol

from siteless.gazetteer.geonames import (
    AdminRegion,
    CountryInfo,
    GeoCity,
    city_keys,
    parse_admin_regions,
    parse_cities,
    parse_countries,
)
from siteless.geo import Point, distance_km

# pg_trgm similarity a misspelt name needs to count as a match ("montral" for "montreal").
MIN_SIMILARITY = 0.5
CITIES_FILE = "cities15000.txt"
COUNTRIES_FILE = "countryInfo.txt"
ADMIN_REGIONS_FILE = "admin1CodesASCII.txt"
_WORD = re.compile(r"\w+")


class Gazetteer(Protocol):
    """Lookups the resolver needs. Cities come back most populous first unless noted."""

    async def cities_named(self, key: str) -> list[GeoCity]:
        """Cities with a name, ASCII name or alternate name whose name_key equals key."""
        ...

    async def cities_like(self, key: str, *, limit: int) -> list[GeoCity]:
        """Cities with a name at least MIN_SIMILARITY similar to key, most similar first."""
        ...

    async def cities_near(self, point: Point, radius_km: float, *, limit: int) -> list[GeoCity]:
        """Cities whose centre is within radius_km of point."""
        ...

    async def largest_cities(
        self, country: str, admin1: str | None, *, limit: int
    ) -> list[GeoCity]:
        """The largest cities of a country, or of one of its first-level divisions."""
        ...

    async def countries(self) -> list[CountryInfo]: ...

    async def admin_regions(self) -> list[AdminRegion]: ...


def trigram_similarity(a: str, b: str) -> float:
    """pg_trgm's similarity(): shared trigrams over all trigrams of both words' padded forms."""
    left, right = _trigrams(a), _trigrams(b)
    if not left or not right:
        return 0.0
    return len(left & right) / len(left | right)


def _trigrams(text: str) -> set[str]:
    grams: set[str] = set()
    for word in _WORD.findall(text):
        padded = f"  {word} "
        grams.update(padded[i : i + 3] for i in range(len(padded) - 2))
    return grams


def by_population(cities: Iterable[GeoCity]) -> list[GeoCity]:
    return sorted(cities, key=lambda city: (-city.population, city.geoname_id))


class MemoryGazetteer:
    """The whole gazetteer in memory: for the eval extract and tests, not the full world."""

    def __init__(
        self,
        cities: Iterable[GeoCity],
        countries: Iterable[CountryInfo],
        regions: Iterable[AdminRegion],
    ) -> None:
        self._cities = by_population(cities)
        self._countries = list(countries)
        self._regions = list(regions)
        self._by_key: defaultdict[str, list[GeoCity]] = defaultdict(list)
        for city in self._cities:
            for key in city_keys(city):
                self._by_key[key].append(city)

    @classmethod
    def from_folder(cls, folder: Path) -> "MemoryGazetteer":
        """Read the three GeoNames files, unzipped, from one folder."""

        def read(name: str) -> list[str]:
            return (folder / name).read_text(encoding="utf-8").splitlines()

        return cls(
            parse_cities(read(CITIES_FILE)),
            parse_countries(read(COUNTRIES_FILE)),
            parse_admin_regions(read(ADMIN_REGIONS_FILE)),
        )

    async def cities_named(self, key: str) -> list[GeoCity]:
        return list(self._by_key.get(key, []))

    async def cities_like(self, key: str, *, limit: int) -> list[GeoCity]:
        scored: dict[int, tuple[float, GeoCity]] = {}
        for name, cities in self._by_key.items():
            similarity = trigram_similarity(key, name)
            if similarity < MIN_SIMILARITY:
                continue
            for city in cities:
                best = scored.get(city.geoname_id)
                if best is None or similarity > best[0]:
                    scored[city.geoname_id] = (similarity, city)
        ranked = sorted(scored.values(), key=lambda s: (-s[0], -s[1].population, s[1].geoname_id))
        return [city for _, city in ranked[:limit]]

    async def cities_near(self, point: Point, radius_km: float, *, limit: int) -> list[GeoCity]:
        near = [c for c in self._cities if distance_km(point, (c.lat, c.lng)) <= radius_km]
        return near[:limit]

    async def largest_cities(
        self, country: str, admin1: str | None, *, limit: int
    ) -> list[GeoCity]:
        inside = [
            c
            for c in self._cities
            if c.country == country and (admin1 is None or c.admin1 == admin1)
        ]
        return inside[:limit]

    async def countries(self) -> list[CountryInfo]:
        return list(self._countries)

    async def admin_regions(self) -> list[AdminRegion]:
        return list(self._regions)
