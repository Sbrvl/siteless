"""The gazetteer in Postgres (migration 0009): reads for the planner, and the bulk load."""

import math
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any, Literal

from psycopg import sql

from siteless.db.pool import Conn
from siteless.gazetteer.geonames import AdminRegion, CountryInfo, GeoCity, city_keys
from siteless.gazetteer.store import MIN_SIMILARITY, by_population
from siteless.geo import EARTH_RADIUS_KM, Point, distance_km
from siteless.planner import PlanningError

# Serialises concurrent loads (two `docker compose up` services, or a person and the stack).
LOAD_LOCK_ID = 7_401_265_119
# Held by `siteless gazetteer load` from download to commit, so /health can say it is loading.
LOADING_LOCK_ID = LOAD_LOCK_ID + 1
type GazetteerState = Literal["loaded", "loading", "missing"]
_CITY_FIELDS = (
    "geoname_id",
    "name",
    "ascii_name",
    "alternate_names",
    "country",
    "admin1",
    "lat",
    "lng",
    "population",
    "feature_code",
)
_COLUMNS = sql.SQL(", ").join(sql.Identifier("c", field) for field in _CITY_FIELDS)
_KM_PER_DEGREE = math.pi * EARTH_RADIUS_KM / 180


@dataclass(frozen=True, slots=True)
class SourceFile:
    """A downloaded file and the SHA-256 of its bytes, recorded with the load."""

    name: str
    sha256: str


class GazetteerNotLoadedError(PlanningError):
    """The gazetteer tables are empty: nothing can be planned without a model until it is loaded."""


class PgGazetteer:
    def __init__(self, conn: Conn) -> None:
        self._conn = conn

    async def cities_named(self, key: str) -> list[GeoCity]:
        query = sql.SQL(
            "SELECT {} FROM gazetteer_names n JOIN gazetteer_cities c USING (geoname_id) "
            "WHERE n.key = %s ORDER BY c.population DESC, c.geoname_id"
        )
        return await self._cities(query.format(_COLUMNS), (key,))

    async def cities_like(self, key: str, *, limit: int) -> list[GeoCity]:
        # `%` (pg_trgm, threshold 0.3) uses the trigram index; the floor is then raised here.
        query = sql.SQL(
            "SELECT {} FROM gazetteer_names n JOIN gazetteer_cities c USING (geoname_id) "
            "WHERE n.key %% %s GROUP BY c.geoname_id HAVING max(similarity(n.key, %s)) >= %s "
            "ORDER BY max(similarity(n.key, %s)) DESC, c.population DESC, c.geoname_id LIMIT %s"
        )
        params = (key, key, MIN_SIMILARITY, key, limit)
        return await self._cities(query.format(_COLUMNS), params)

    async def cities_near(self, point: Point, radius_km: float, *, limit: int) -> list[GeoCity]:
        lat, lng = point
        lat_span = radius_km / _KM_PER_DEGREE
        # shortcut: the box does not wrap across the antimeridian (Fiji, Chukotka); a circle
        # there misses the cities on the other side until the query is split in two.
        lng_span = min(180.0, lat_span / max(math.cos(math.radians(lat)), 0.01))
        query = sql.SQL(
            "SELECT {} FROM gazetteer_cities c "
            "WHERE c.lat BETWEEN %s AND %s AND c.lng BETWEEN %s AND %s"
        )
        candidates = await self._cities(
            query.format(_COLUMNS),
            (lat - lat_span, lat + lat_span, lng - lng_span, lng + lng_span),
        )
        inside = [c for c in candidates if distance_km(point, (c.lat, c.lng)) <= radius_km]
        return by_population(inside)[:limit]

    async def largest_cities(
        self, country: str, admin1: str | None, *, limit: int
    ) -> list[GeoCity]:
        query = sql.SQL(
            "SELECT {} FROM gazetteer_cities c WHERE c.country = %s "
            "AND (%s::text IS NULL OR c.admin1 = %s) "
            "ORDER BY c.population DESC, c.geoname_id LIMIT %s"
        )
        return await self._cities(query.format(_COLUMNS), (country, admin1, admin1, limit))

    async def countries(self) -> list[CountryInfo]:
        cursor = await self._conn.execute(
            "SELECT code, iso3, name, languages FROM gazetteer_countries ORDER BY code"
        )
        rows = await cursor.fetchall()
        if not rows and (await gazetteer_status(self._conn))[0] == "loading":
            msg = "The city database is still loading; try again in a minute"
            raise GazetteerNotLoadedError(msg)
        if not rows:
            msg = (
                "The place gazetteer is not loaded: run `siteless gazetteer load` "
                "(docker compose runs it on first start), or set LLM_API_KEY to plan with a model"
            )
            raise GazetteerNotLoadedError(msg)
        return [CountryInfo(code, iso3, name, tuple(langs)) for code, iso3, name, langs in rows]

    async def admin_regions(self) -> list[AdminRegion]:
        cursor = await self._conn.execute(
            "SELECT country, code, name, ascii_name FROM gazetteer_admin1 ORDER BY country, code"
        )
        return [AdminRegion(*row) for row in await cursor.fetchall()]

    async def _cities(self, query: sql.Composed, params: tuple[Any, ...]) -> list[GeoCity]:
        cursor = await self._conn.execute(query, params)
        return [_city(row) for row in await cursor.fetchall()]


def _city(row: tuple[Any, ...]) -> GeoCity:
    geoname_id, name, ascii_name, alternates, country, admin1, lat, lng, population, code = row
    return GeoCity(
        geoname_id, name, ascii_name, tuple(alternates), country, admin1, lat, lng, population, code
    )


async def gazetteer_status(conn: Conn) -> tuple[GazetteerState, int]:
    """Whether the gazetteer is loaded (and its city count), being loaded, or missing."""
    cursor = await conn.execute("SELECT count(*) FROM gazetteer_cities")
    row = await cursor.fetchone()
    cities = int(row[0]) if row else 0
    if cities:
        return "loaded", cities
    # A bigint advisory key shows in pg_locks as classid (high 32 bits) and objid (low 32 bits).
    cursor = await conn.execute(
        "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1 "
        "AND (classid::bigint << 32 | objid::bigint) = %s)",
        (LOADING_LOCK_ID,),
    )
    row = await cursor.fetchone()
    return ("loading" if row and row[0] else "missing"), 0


async def loaded_sources(conn: Conn) -> list[SourceFile]:
    cursor = await conn.execute("SELECT file, sha256 FROM gazetteer_sources ORDER BY file")
    return [SourceFile(*row) for row in await cursor.fetchall()]


async def replace_gazetteer(
    conn: Conn,
    *,
    cities: Iterable[GeoCity],
    countries: Iterable[CountryInfo],
    regions: Iterable[AdminRegion],
    sources: tuple[SourceFile, SourceFile, SourceFile],
) -> tuple[int, int, int]:
    """Replace every gazetteer table in one transaction; returns the city, country and region
    counts. `sources` are the cities, countries and regions files, in that order."""
    async with conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock(%s)", (LOAD_LOCK_ID,))
        await conn.execute(
            "TRUNCATE gazetteer_names, gazetteer_cities, gazetteer_admin1, gazetteer_countries, "
            "gazetteer_sources"
        )
        counts = (
            await _copy_cities(conn, cities),
            await _copy(
                conn,
                "COPY gazetteer_countries (code, iso3, name, languages) FROM STDIN",
                ((c.code, c.iso3, c.name, list(c.languages)) for c in countries),
            ),
            await _copy(
                conn,
                "COPY gazetteer_admin1 (country, code, name, ascii_name) FROM STDIN",
                ((r.country, r.code, r.name, r.ascii_name) for r in regions),
            ),
        )
        for source, rows in zip(sources, counts, strict=True):
            await conn.execute(
                "INSERT INTO gazetteer_sources (file, sha256, rows) VALUES (%s, %s, %s)",
                (source.name, source.sha256, rows),
            )
    return counts


async def _copy_cities(conn: Conn, cities: Iterable[GeoCity]) -> int:
    names: list[tuple[str, int]] = []

    def rows() -> Iterable[tuple[Any, ...]]:
        for c in cities:
            names.extend((key, c.geoname_id) for key in city_keys(c))
            yield (
                c.geoname_id,
                c.name,
                c.ascii_name,
                list(c.alternate_names),
                c.country,
                c.admin1,
                c.lat,
                c.lng,
                c.population,
                c.feature_code,
            )

    count = await _copy(
        conn,
        "COPY gazetteer_cities (geoname_id, name, ascii_name, alternate_names, country, admin1, "
        "lat, lng, population, feature_code) FROM STDIN",
        rows(),
    )
    await _copy(conn, "COPY gazetteer_names (key, geoname_id) FROM STDIN", names)
    return count


async def _copy(conn: Conn, statement: str, rows: Iterable[tuple[Any, ...]]) -> int:
    count = 0
    async with conn.cursor() as cursor, cursor.copy(statement.encode()) as copy:
        for row in rows:
            await copy.write_row(row)
            count += 1
    return count
