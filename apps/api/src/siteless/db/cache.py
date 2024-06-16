"""Serper responses cached in Postgres, so repeated queries across runs cost no credits."""

from datetime import timedelta
from typing import Any

from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from siteless.db.pool import Conn

DEFAULT_TTL = timedelta(days=7)


class PostgresCache:
    """Implements the SerperCache protocol."""

    def __init__(self, pool: AsyncConnectionPool[Conn], *, ttl: timedelta = DEFAULT_TTL) -> None:
        self._pool = pool
        self._ttl = ttl

    async def get(self, key: str) -> list[dict[str, Any]] | None:
        async with self._pool.connection() as conn:
            cursor = await conn.execute(
                "SELECT body FROM serper_cache WHERE key = %s AND created_at > now() - %s",
                (key, self._ttl),
            )
            row = await cursor.fetchone()
        if row is None:
            return None
        body: list[dict[str, Any]] = row[0]
        return body

    async def set(self, key: str, places: list[dict[str, Any]]) -> None:
        async with self._pool.connection() as conn:
            await conn.execute(
                "DELETE FROM serper_cache WHERE created_at <= now() - %s", (self._ttl,)
            )
            await conn.execute(
                """
                INSERT INTO serper_cache (key, body) VALUES (%s, %s)
                ON CONFLICT (key) DO UPDATE SET body = excluded.body, created_at = now()
                """,
                (key, Jsonb(places)),
            )
