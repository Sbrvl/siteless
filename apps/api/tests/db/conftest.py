"""Each test gets its own Postgres schema, migrated from scratch and dropped afterwards."""

import os
import uuid
from collections.abc import AsyncIterator

import pytest
from psycopg import AsyncConnection, sql
from psycopg_pool import AsyncConnectionPool

from siteless.db.migrate import apply_migrations
from siteless.db.pool import Conn, create_pool

DEFAULT_URL = "postgresql://localhost/siteless_test"


@pytest.fixture
async def conninfo() -> AsyncIterator[str]:
    url = os.environ.get("TEST_DATABASE_URL", DEFAULT_URL)
    schema = f"t_{uuid.uuid4().hex}"
    async with await AsyncConnection.connect(url, autocommit=True) as admin:
        await admin.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
        try:
            yield f"{url}{'&' if '?' in url else '?'}options=-csearch_path%3D{schema},public"
        finally:
            await admin.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))


@pytest.fixture
async def conn(conninfo: str) -> AsyncIterator[Conn]:
    async with await AsyncConnection.connect(conninfo, autocommit=True) as connection:
        await apply_migrations(connection)
        yield connection


@pytest.fixture
async def pool(conn: Conn, conninfo: str) -> AsyncIterator[AsyncConnectionPool[Conn]]:
    """A pool on the test schema; depends on `conn` so migrations are applied first."""
    async with create_pool(conninfo, max_size=4) as opened:
        yield opened
