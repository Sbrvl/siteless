"""Async client for Serper's Google Maps endpoint: rate limited, retried, cached, credit counted."""

import asyncio
import math
import random
import time
from collections.abc import Awaitable, Callable
from typing import Any, Literal, Protocol

import httpx2

from siteless.models import Place, SearchQuery
from siteless.sources import PlaceSearch, SourceError, SourceRejectedError, SourceResult

MAPS_URL = "https://google.serper.dev/maps"
# Sources disagree (1 vs 3); 3 per page per https://apiserpent.com/blog/serper-pricing-credits-explained.
# Serper's own "credits" field in each response wins when present.
MAPS_CREDITS_PER_REQUEST = 3
MAX_ATTEMPTS = 4
BACKOFF_BASE_SECONDS = 0.5
RETRY_AFTER_MAX_SECONDS = 30.0
# Interface language of every request (decision D17): Google then labels place categories in
# English whatever the country, so one keyword table classifies them. The term keeps its language.
RESULT_LANGUAGE = "en"

Clock = Callable[[], float]
Sleep = Callable[[float], Awaitable[None]]
RawPlace = dict[str, Any]


class SerperError(SourceError):
    """A Serper call failed in a way the caller should report, not retry."""


class SerperAuthError(SerperError, SourceRejectedError):
    """Serper rejected the key: every further call would fail the same way."""


class SerperCache(Protocol):
    async def get(self, key: str) -> list[RawPlace] | None: ...

    async def set(self, key: str, places: list[RawPlace]) -> None: ...


class MemoryCache:
    """Process-local cache, for tests and single-run use."""

    def __init__(self) -> None:
        self._entries: dict[str, list[RawPlace]] = {}

    async def get(self, key: str) -> list[RawPlace] | None:
        return self._entries.get(key)

    async def set(self, key: str, places: list[RawPlace]) -> None:
        self._entries[key] = places


Fetched = tuple[list[RawPlace], tuple[Place, ...], int, bool]


class RateLimiter:
    """Token bucket with a burst of one: requests leave at most `rps` per second."""

    def __init__(self, rps: float, clock: Clock, sleep: Sleep) -> None:
        self._interval = 1.0 / rps
        self._clock = clock
        self._sleep = sleep
        self._next_slot = 0.0
        self._lock = asyncio.Lock()

    async def wait(self) -> None:
        # Sleep under the lock and restart the interval on waking, so a stalled loop cannot burst.
        async with self._lock:
            delay = self._next_slot - self._clock()
            if delay > 0:
                await self._sleep(delay)
            self._next_slot = self._clock() + self._interval


def cache_key(query: SearchQuery) -> str:
    """One entry per distinct request: country, interface language, page and query text."""
    country = query.country.lower()
    return f"maps:{country}:{RESULT_LANGUAGE}:{query.page}:{query.q.strip().lower()}"


def _float(value: Any) -> float | None:
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if math.isfinite(result) else None


def _count(value: Any) -> int:
    try:
        return int(str(value).replace(",", ""))
    except ValueError:
        return 0


def _text(value: Any) -> str | None:
    text = str(value).strip() if value is not None else ""
    return text or None


def _types(raw: RawPlace) -> tuple[str, ...]:
    types = raw.get("types")
    if isinstance(types, str):
        types = [types]
    if not isinstance(types, list) or not types:
        types = [raw.get("type") or raw.get("category")]
    return tuple(t for t in types if isinstance(t, str) and t)


def parse_place(raw: RawPlace, query: SearchQuery) -> Place | None:
    """Turn one Serper place into a Place; None when it has no name to show."""
    name = _text(raw.get("title"))
    if name is None:
        return None
    return Place(
        place_id=_text(raw.get("placeId")),
        cid=_text(raw.get("cid")),
        name=name,
        address=_text(raw.get("address")) or "",
        latitude=_float(raw.get("latitude")),
        longitude=_float(raw.get("longitude")),
        phone=_text(raw.get("phoneNumber")),
        website=_text(raw.get("website")),
        types=_types(raw),
        rating=_float(raw.get("rating")),
        review_count=_count(raw.get("ratingCount")),
        source_query=query,
    )


def _parse_places(raw_places: list[RawPlace], query: SearchQuery) -> tuple[Place, ...]:
    parsed = (parse_place(raw, query) for raw in raw_places)
    return tuple(place for place in parsed if place is not None)


def _raw_places(body: dict[str, Any]) -> list[RawPlace]:
    places = body.get("places")
    if places is None:
        return []
    if not isinstance(places, list) or not all(isinstance(p, dict) for p in places):
        raise SerperError("Serper returned malformed places")
    return places


def _credits(body: dict[str, Any]) -> int:
    """Serper's reported cost when it is a clean non-negative whole number, else our estimate."""
    value = body.get("credits")
    if isinstance(value, bool) or not isinstance(value, int | float):
        return MAPS_CREDITS_PER_REQUEST
    if not math.isfinite(value) or value < 0 or value != int(value):
        return MAPS_CREDITS_PER_REQUEST
    return int(value)


def _retry_after(response: httpx2.Response) -> float | None:
    seconds = _float(response.headers.get("Retry-After"))
    if seconds is None or seconds < 0:
        return None
    return min(seconds, RETRY_AFTER_MAX_SECONDS)


def _backoff(attempt: int) -> float:
    base = BACKOFF_BASE_SECONDS * 2 ** (attempt - 1)
    return float(base + random.uniform(0, base))  # noqa: S311 - jitter, not a secret


class _RetryableError(Exception):
    def __init__(self, reason: str, retry_after: float | None = None) -> None:
        super().__init__(reason)
        self.retry_after = retry_after


class SerperClient:
    """A place source (see sources.py) over Google Maps listings."""

    name: Literal["serper"] = "serper"

    def __init__(
        self,
        api_key: str,
        *,
        http: httpx2.AsyncClient,
        rps: float,
        cache: SerperCache,
        clock: Clock = time.monotonic,
        sleep: Sleep = asyncio.sleep,
    ) -> None:
        self._api_key = api_key
        self._http = http
        self._cache = cache
        self._sleep = sleep
        self._limiter = RateLimiter(rps, clock, sleep)
        self._in_flight: dict[str, asyncio.Future[Fetched]] = {}
        self.credits_used = 0

    async def search(self, search: PlaceSearch) -> SourceResult:
        """Search the query text by name (decision D17); the circle and category are not used."""
        return await self.search_maps(search.query)

    async def search_maps(self, query: SearchQuery) -> SourceResult:
        """Search once per cache key: concurrent identical queries share one paid request."""
        key = cache_key(query)
        shared = self._in_flight.get(key)
        if shared is None:
            task = asyncio.ensure_future(self._lookup(key, query))
            self._in_flight[key] = task
            task.add_done_callback(lambda _: self._in_flight.pop(key, None))
            _, places, credits, cached = await asyncio.shield(task)
            return SourceResult(places=places, credits=credits, cached=cached)
        raw_places, _, _, _ = await asyncio.shield(shared)
        return SourceResult(places=_parse_places(raw_places, query), credits=0, cached=True)

    async def _lookup(self, key: str, query: SearchQuery) -> Fetched:
        cached = await self._cache.get(key)
        if cached is not None:
            return cached, _parse_places(cached, query), 0, True
        body = await self._post_with_retries(query)
        raw_places = _raw_places(body)
        places = _parse_places(raw_places, query)
        credits = _credits(body)
        self.credits_used += credits
        await self._cache.set(key, raw_places)
        return raw_places, places, credits, False

    async def _post_with_retries(self, query: SearchQuery) -> dict[str, Any]:
        last_error: _RetryableError | None = None
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                return await self._post(query)
            except _RetryableError as exc:
                last_error = exc
            if attempt < MAX_ATTEMPTS:
                await self._sleep(max(_backoff(attempt), last_error.retry_after or 0.0))
        msg = f"Serper failed after {MAX_ATTEMPTS} attempts for {query.q!r}: {last_error}"
        raise SerperError(msg) from last_error

    async def _post(self, query: SearchQuery) -> dict[str, Any]:
        await self._limiter.wait()
        payload = {
            "q": query.q,
            "gl": query.country.lower(),
            "hl": RESULT_LANGUAGE,
            "page": query.page,
        }
        try:
            response = await self._http.post(
                MAPS_URL, json=payload, headers={"X-API-KEY": self._api_key}
            )
        except httpx2.TransportError as exc:
            raise _RetryableError(f"network error ({type(exc).__name__})") from exc
        return _check(response)


def _check(response: httpx2.Response) -> dict[str, Any]:
    status = response.status_code
    if status in (401, 403):
        msg = f"Serper rejected the API key (HTTP {status}); check SERPER_API_KEY"
        raise SerperAuthError(msg)
    if status == 429:
        raise _RetryableError("HTTP 429", _retry_after(response))
    if status >= 500:
        raise _RetryableError(f"HTTP {status}")
    if status >= 400:
        msg = f"Serper refused the request (HTTP {status}): {response.text[:200]}"
        raise SerperError(msg)
    try:
        body = response.json()
    except ValueError as exc:
        raise SerperError("Serper returned a body that is not JSON") from exc
    if not isinstance(body, dict):
        raise SerperError("Serper returned JSON that is not an object")
    return body
