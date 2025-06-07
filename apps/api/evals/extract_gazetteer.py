"""Write the small GeoNames extract the deterministic planner's evals run on (evals/gazetteer/).

Plans every eval case, tuned and held out, against the full GeoNames files and keeps exactly the
cities, countries and regions the planner read, so the evals score the same plans as the full
gazetteer gives, offline and without Postgres. Run it after adding a case:

    uv run python evals/extract_gazetteer.py /path/to/folder-with-the-geonames-files

The folder holds cities15000.txt (unzipped), countryInfo.txt and admin1CodesASCII.txt from
https://download.geonames.org/export/dump/ (CC BY 4.0, GeoNames).
"""

import argparse
import asyncio
import sys
from pathlib import Path

from run_evals import DATASET, HOLDOUT, MAX_QUERIES, load_cases

from siteless.deterministic_planner import DeterministicPlanner
from siteless.gazetteer.geonames import AdminRegion, CountryInfo, GeoCity
from siteless.gazetteer.store import (
    ADMIN_REGIONS_FILE,
    CITIES_FILE,
    COUNTRIES_FILE,
    MemoryGazetteer,
)
from siteless.geo import Point
from siteless.planner import PlanningError

EXTRACT_DIR = Path(__file__).resolve().parent / "gazetteer"
HEADER = "# Extract of GeoNames (geonames.org), CC BY 4.0, for the planner evals.\n"


class RecordingGazetteer:
    """Answers from the full gazetteer and remembers every city it handed out."""

    def __init__(self, full: MemoryGazetteer) -> None:
        self._full = full
        self.seen: set[int] = set()

    def _keep(self, cities: list[GeoCity]) -> list[GeoCity]:
        self.seen.update(city.geoname_id for city in cities)
        return cities

    async def cities_named(self, key: str) -> list[GeoCity]:
        return self._keep(await self._full.cities_named(key))

    async def cities_like(self, key: str, *, limit: int) -> list[GeoCity]:
        return self._keep(await self._full.cities_like(key, limit=limit))

    async def cities_near(self, point: Point, radius_km: float, *, limit: int) -> list[GeoCity]:
        return self._keep(await self._full.cities_near(point, radius_km, limit=limit))

    async def largest_cities(
        self, country: str, admin1: str | None, *, limit: int
    ) -> list[GeoCity]:
        return self._keep(await self._full.largest_cities(country, admin1, limit=limit))

    async def countries(self) -> list[CountryInfo]:
        return await self._full.countries()

    async def admin_regions(self) -> list[AdminRegion]:
        return await self._full.admin_regions()


async def seen_cities(full: MemoryGazetteer) -> set[int]:
    recording = RecordingGazetteer(full)
    planner = DeterministicPlanner(recording)
    for case in [*load_cases(DATASET), *load_cases(HOLDOUT)]:
        try:
            await planner.plan(case.niche, case.where, max_queries=MAX_QUERIES)
        except PlanningError:
            continue
    return recording.seen


def write_extract(source: Path, keep: set[int]) -> None:
    EXTRACT_DIR.mkdir(exist_ok=True)
    rows = source.joinpath(CITIES_FILE).read_text(encoding="utf-8").splitlines()
    cities = [row for row in rows if int(row.split("\t", 1)[0]) in keep]
    countries = {row.split("\t")[8] for row in cities}
    regions = [
        row
        for row in source.joinpath(ADMIN_REGIONS_FILE).read_text(encoding="utf-8").splitlines()
        if row.split(".", 1)[0] in countries
    ]
    # The city file has no comment syntax; the attribution is in the country file and README.
    EXTRACT_DIR.joinpath(CITIES_FILE).write_text("\n".join(cities) + "\n", encoding="utf-8")
    EXTRACT_DIR.joinpath(ADMIN_REGIONS_FILE).write_text("\n".join(regions) + "\n", "utf-8")
    country_text = source.joinpath(COUNTRIES_FILE).read_text(encoding="utf-8")
    EXTRACT_DIR.joinpath(COUNTRIES_FILE).write_text(HEADER + country_text, encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="folder with the three GeoNames files")
    args = parser.parse_args(argv)
    keep = asyncio.run(seen_cities(MemoryGazetteer.from_folder(args.source)))
    write_extract(args.source, keep)
    sys.stdout.write(f"kept {len(keep)} cities in {EXTRACT_DIR}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
