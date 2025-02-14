"""Place thumbnails served by the API, so the browser never contacts the image host.

The thumbnail Serper lists is fetched once, server-side, from an allow-listed host only, checked
for type and size, and kept in Postgres for 7 days. Anything that fails is a missing photo, and
the failure is remembered for an hour so a dead image is not fetched on every view. No database
connection is held while the image host is contacted.
"""

import asyncio
from datetime import timedelta
from urllib.parse import urlsplit

import httpx2
import structlog
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel

from siteless.db.pool import Conn

# Google serves Maps photos from these; any other host is never contacted.
PHOTO_HOST_SUFFIXES = (".googleusercontent.com", ".ggpht.com", ".gstatic.com")
MAX_PHOTO_BYTES = 2 * 1024 * 1024
# Per network step, and for the whole download: a host that trickles bytes still gives up.
PHOTO_TIMEOUT_SECONDS = 10.0
PHOTO_DEADLINE_SECONDS = 15.0
PHOTO_TTL = timedelta(days=7)
FAILED_PHOTO_TTL = timedelta(hours=1)
# Leading bytes of each image format a page may show, checked against the body itself.
_SIGNATURES = (
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"GIF87a", "image/gif"),
    (b"GIF89a", "image/gif"),
)
log = structlog.get_logger(__name__)


class Photo(BaseModel):
    content_type: str
    body: bytes


def is_allowed_photo_url(url: str) -> bool:
    """An https URL on an allow-listed image host, with no credentials or unusual port."""
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return False
    host = (parts.hostname or "").lower()
    return (
        parts.scheme == "https"
        and port in (None, 443)
        and parts.username is None
        and host.endswith(PHOTO_HOST_SUFFIXES)
    )


def image_type(body: bytes) -> str | None:
    """The image format the bytes really are, or None when they are not one a page may show."""
    if body[:4] == b"RIFF" and body[8:12] == b"WEBP":
        return "image/webp"
    return next((kind for magic, kind in _SIGNATURES if body.startswith(magic)), None)


async def download_photo(http: httpx2.AsyncClient, url: str) -> Photo | None:
    """The image at `url`, or None when the host, status, type or size is not acceptable."""
    if not is_allowed_photo_url(url):
        return None
    try:
        async with asyncio.timeout(PHOTO_DEADLINE_SECONDS):
            body = await _read_image(http, url)
    except (httpx2.HTTPError, TimeoutError) as exc:
        log.warning("photo.fetch_failed", host=urlsplit(url).hostname, error=type(exc).__name__)
        return None
    content_type = None if body is None else image_type(body)
    return (
        None
        if body is None or content_type is None
        else Photo(content_type=content_type, body=body)
    )


async def _read_image(http: httpx2.AsyncClient, url: str) -> bytes | None:
    # Redirects are never followed: the target could be any host.
    async with http.stream(
        "GET", url, timeout=PHOTO_TIMEOUT_SECONDS, follow_redirects=False
    ) as response:
        if response.status_code != httpx2.codes.OK:
            return None
        if not response.headers.get("content-type", "").startswith("image/"):
            return None
        body = bytearray()
        async for chunk in response.aiter_bytes():
            body += chunk
            if len(body) > MAX_PHOTO_BYTES:
                return None
    return bytes(body)


type Cached = tuple[str | None, Photo | None, bool]


async def _cached(pool: AsyncConnectionPool[Conn], place_pk: int) -> Cached:
    """(thumbnail URL, cached photo, whether a recent fetch of it failed)."""
    async with pool.connection() as conn:
        cursor = await conn.execute(
            """
            SELECT p.thumbnail_url, ph.content_type, ph.body, ph.place_id IS NOT NULL
            FROM places p LEFT JOIN place_photos ph
                ON ph.place_id = p.id AND ph.source_url = p.thumbnail_url
                AND ph.fetched_at > now() - CASE WHEN ph.body IS NULL THEN %s ELSE %s END
            WHERE p.id = %s
            """,
            (FAILED_PHOTO_TTL, PHOTO_TTL, place_pk),
        )
        row = await cursor.fetchone()
    if row is None:
        return None, None, False
    url, content_type, body, remembered = row
    photo = None if body is None else Photo(content_type=content_type, body=body)
    return url, photo, remembered and photo is None


async def _remember(
    pool: AsyncConnectionPool[Conn], place_pk: int, url: str, photo: Photo | None
) -> None:
    content_type, body = (None, None) if photo is None else (photo.content_type, photo.body)
    async with pool.connection() as conn:
        await conn.execute(
            """
            INSERT INTO place_photos (place_id, source_url, content_type, body)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (place_id) DO UPDATE SET source_url = excluded.source_url,
                content_type = excluded.content_type, body = excluded.body, fetched_at = now()
            """,
            (place_pk, url, content_type, body),
        )


async def place_photo(
    pool: AsyncConnectionPool[Conn], http: httpx2.AsyncClient, place_pk: int
) -> Photo | None:
    """The place's thumbnail from the cache, or fetched and cached; None when it has none.

    The download runs between two short connections, never while one is held.
    """
    url, photo, failed_recently = await _cached(pool, place_pk)
    if url is None or photo is not None or failed_recently:
        return photo
    photo = await download_photo(http, url)
    await _remember(pool, place_pk, url, photo)
    return photo
