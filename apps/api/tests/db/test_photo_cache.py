"""The photo cache over a real Postgres: no connection held while downloading, failures kept."""

from collections.abc import AsyncIterator

import httpx2
import pytest
from psycopg_pool import AsyncConnectionPool

from siteless.db.pool import Conn, create_pool
from siteless.photos import place_photo

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
URL = "https://lh3.googleusercontent.com/p/AF1Qsynthetic"


@pytest.fixture
async def one_connection(conn: Conn, conninfo: str) -> AsyncIterator[AsyncConnectionPool[Conn]]:
    """A pool of a single connection: holding it during a download would starve the handler."""
    async with create_pool(conninfo, max_size=1) as opened:
        yield opened


async def a_place(conn: Conn, thumbnail: str | None = URL) -> int:
    cursor = await conn.execute(
        """
        INSERT INTO places (name, address, city, region, country, presence, category, score,
                            thumbnail_url)
        VALUES ('Plomberie Exemple', '1 Rue Fictive', 'Laval', 'QC', 'CA', 'none', 'plumber', 50,
                %s)
        RETURNING id
        """,
        (thumbnail,),
    )
    row = await cursor.fetchone()
    assert row is not None
    return int(row[0])


def http(handler: object) -> httpx2.AsyncClient:
    return httpx2.AsyncClient(transport=httpx2.MockTransport(handler))  # type: ignore[arg-type]


async def test_no_connection_is_held_while_the_image_downloads(
    conn: Conn, one_connection: AsyncConnectionPool[Conn]
) -> None:
    place = await a_place(conn)

    async def handler(_: httpx2.Request) -> httpx2.Response:
        # Another request needing the pool's only connection must get it during the download.
        async with one_connection.connection(timeout=2) as other:
            await other.execute("SELECT 1")
        return httpx2.Response(200, content=JPEG, headers={"content-type": "image/jpeg"})

    photo = await place_photo(one_connection, http(handler), place)

    assert photo is not None
    assert photo.body == JPEG


async def test_a_photo_is_fetched_once_and_served_from_the_cache(
    conn: Conn, one_connection: AsyncConnectionPool[Conn]
) -> None:
    place = await a_place(conn)
    calls: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls.append(str(request.url))
        return httpx2.Response(200, content=JPEG, headers={"content-type": "image/jpeg"})

    client = http(handler)
    first = await place_photo(one_connection, client, place)
    second = await place_photo(one_connection, client, place)

    assert first == second
    assert calls == [URL]


async def test_a_failed_fetch_is_remembered_for_an_hour(
    conn: Conn, one_connection: AsyncConnectionPool[Conn]
) -> None:
    place = await a_place(conn)
    calls: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        calls.append(str(request.url))
        return httpx2.Response(404)

    client = http(handler)
    assert await place_photo(one_connection, client, place) is None
    assert await place_photo(one_connection, client, place) is None
    assert len(calls) == 1

    await conn.execute("UPDATE place_photos SET fetched_at = now() - interval '61 minutes'")
    assert await place_photo(one_connection, client, place) is None
    assert len(calls) == 2


async def test_a_new_thumbnail_is_fetched_even_after_a_failure(
    conn: Conn, one_connection: AsyncConnectionPool[Conn]
) -> None:
    place = await a_place(conn)
    replies = [
        httpx2.Response(404),
        httpx2.Response(200, content=JPEG, headers={"content-type": "image/jpeg"}),
    ]
    client = http(lambda _: replies.pop(0))

    assert await place_photo(one_connection, client, place) is None
    await conn.execute("UPDATE places SET thumbnail_url = %s", (f"{URL}-new",))
    assert await place_photo(one_connection, client, place) is not None


async def test_a_place_without_a_thumbnail_contacts_nobody(
    conn: Conn, one_connection: AsyncConnectionPool[Conn]
) -> None:
    place = await a_place(conn, thumbnail=None)

    def handler(_: httpx2.Request) -> httpx2.Response:
        raise AssertionError("no thumbnail, so no request")

    assert await place_photo(one_connection, http(handler), place) is None
    assert await place_photo(one_connection, http(handler), place + 1000) is None
