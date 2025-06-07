"""Each test gets its own Postgres schema, migrated from scratch and dropped afterwards."""

import os
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from pathlib import Path
from typing import Any

import httpx2
import pytest
from psycopg import AsyncConnection, sql
from psycopg_pool import AsyncConnectionPool

from siteless.api import create_app
from siteless.db.migrate import apply_migrations
from siteless.db.pool import Conn, create_pool
from siteless.gazetteer.geonames import parse_admin_regions, parse_cities, parse_countries
from siteless.gazetteer.pg import SourceFile, replace_gazetteer
from siteless.runner import RunDeps, serper_client
from siteless.settings import Settings

DEFAULT_URL = "postgresql://localhost/siteless_test"
GAZETTEER_FIXTURES = Path(__file__).parents[1] / "fixtures" / "gazetteer"
type ClientFactory = Callable[..., AbstractAsyncContextManager[httpx2.AsyncClient]]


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


@pytest.fixture
def api(conninfo: str) -> ClientFactory:
    @asynccontextmanager
    async def open_client(
        photo_transport: httpx2.AsyncBaseTransport | None = None, **overrides: Any
    ) -> AsyncIterator[httpx2.AsyncClient]:
        settings = {"database_url": conninfo, "demo_mode": True, **overrides}
        app = create_app(Settings(**settings), photo_transport=photo_transport)
        async with app.router.lifespan_context(app):
            transport = httpx2.ASGITransport(app=app)
            async with httpx2.AsyncClient(transport=transport, base_url="http://test") as client:
                yield client

    return open_client


@pytest.fixture
async def client(api: ClientFactory, conn: Conn) -> AsyncIterator[httpx2.AsyncClient]:
    async with api() as opened:
        yield opened


@pytest.fixture
async def worker(pool: AsyncConnectionPool[Conn], conninfo: str) -> AsyncIterator[RunDeps]:
    settings = Settings(database_url=conninfo, demo_mode=True)
    async with serper_client(settings, pool) as serper:
        yield RunDeps(pool=pool, source=serper, settings=settings, worker_id="w1", paid=False)


async def load_gazetteer(conn: Conn) -> None:
    """Load the hand-written GeoNames fixture into the test schema."""

    def read(name: str) -> list[str]:
        return (GAZETTEER_FIXTURES / name).read_text(encoding="utf-8").splitlines()

    await replace_gazetteer(
        conn,
        cities=parse_cities(read("cities15000.txt")),
        countries=parse_countries(read("countryInfo.txt")),
        regions=parse_admin_regions(read("admin1CodesASCII.txt")),
        sources=(SourceFile("a", "0" * 64), SourceFile("b", "0" * 64), SourceFile("c", "0" * 64)),
    )
