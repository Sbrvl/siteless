from datetime import timedelta

from siteless.db.cache import PostgresCache
from siteless.db.pool import Conn, create_pool
from siteless.serper import SerperCache

PLACES = [{"title": "Plomberie Roy", "phoneNumber": "(819) 555-0101"}]


async def test_round_trip_and_overwrite(conn: Conn, conninfo: str) -> None:
    async with create_pool(conninfo) as pool:
        cache: SerperCache = PostgresCache(pool)
        assert await cache.get("k") is None
        await cache.set("k", PLACES)
        assert await cache.get("k") == PLACES
        await cache.set("k", [])
        assert await cache.get("k") == []


async def test_expired_entries_are_misses(conn: Conn, conninfo: str) -> None:
    async with create_pool(conninfo) as pool:
        cache = PostgresCache(pool, ttl=timedelta(days=7))
        await cache.set("k", PLACES)
        await conn.execute("UPDATE serper_cache SET created_at = now() - interval '8 days'")
        assert await cache.get("k") is None


async def test_set_deletes_expired_entries(conn: Conn, conninfo: str) -> None:
    async with create_pool(conninfo) as pool:
        cache = PostgresCache(pool, ttl=timedelta(days=7))
        await cache.set("old", PLACES)
        await conn.execute("UPDATE serper_cache SET created_at = now() - interval '8 days'")
        await cache.set("new", PLACES)
        cursor = await conn.execute("SELECT key FROM serper_cache")
        assert await cursor.fetchall() == [("new",)]
