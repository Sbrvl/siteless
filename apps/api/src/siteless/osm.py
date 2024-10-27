"""Free place source: businesses from OpenStreetMap through the Overpass API (decision D24).

Query language: https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL. Public instances
answer overload with HTTP 429 (rate limit) or 504 (no capacity), and a query that runs out of
time or memory, or a broken backend, with HTTP 200 and a "runtime error" in a JSON remark or an
HTML page (https://dev.overpass-api.de/overpass-doc/en/preface/commons.html); all of these move
the query to the next instance and are retried.
"""

import asyncio
import math
import random
import re
import time
from collections.abc import Sequence
from importlib.metadata import version
from typing import Any, Literal
from urllib.parse import urlsplit

import httpx2
import structlog

from siteless.categories import OTHER, normalise_category
from siteless.geo import distance_km
from siteless.models import Area, Place, Presence
from siteless.osm_tags import BUSINESS_KEYS, OSM_TAGS
from siteless.presence import classify_presence
from siteless.serper import Clock, RateLimiter, SerperCache, Sleep
from siteless.sources import PlaceSearch, SourceError, SourceResult

# Identifies the app to instance operators, as their policies ask; no personal data.
USER_AGENT = f"siteless/{version('siteless')} (+https://github.com/Sbrvl/siteless)"
QUERY_TIMEOUT_SECONDS = 25
# The server may queue a request for 15 s before it starts, then run it for up to the timeout.
HTTP_TIMEOUT_SECONDS = QUERY_TIMEOUT_SECONDS + 20.0
# Overpass returns the first matches by id, not by distance, so a capped answer is flagged.
RESULT_LIMIT = 500
# One request a second keeps well inside every public instance's fair use.
DEFAULT_RPS = 1.0
MAX_ATTEMPTS = 4
BACKOFF_BASE_SECONDS = 2.0
RETRY_STATUSES = frozenset({429, 502, 503, 504})
RETRY_AFTER_MAX_SECONDS = 30.0
# Words of an Overpass error page that mean "busy or broken, try again or elsewhere".
BUSY_MARKERS = ("runtime error", "rate_limited", "timeout", "too many requests")

SITE_KEYS = ("website", "contact:website", "url")
# The network each social key links to; its value is a profile link or a bare account name.
SOCIAL_KEYS = {"contact:facebook": "facebook.com", "contact:instagram": "instagram.com"}
PHONE_KEYS = ("phone", "contact:phone", "contact:mobile")
ELEMENT_TYPES = frozenset({"node", "way", "relation"})
CACHED_FIELDS = ("type", "id", "lat", "lon", "center", "tags")
# Countries whose addresses put the house number before the street ("12 Main Street").
NUMBER_FIRST = frozenset(
    {"US", "CA", "GB", "IE", "AU", "NZ", "FR", "BE", "LU", "MC", "ZA", "IN", "PH", "SG", "MY", "IL"}
)

RawElement = dict[str, Any]
log = structlog.get_logger(__name__)


class OverpassError(SourceError):
    """An Overpass search failed; the message says what to change."""


class _RetryableError(Exception):
    def __init__(self, reason: str, retry_after: float | None = None) -> None:
        super().__init__(reason)
        self.retry_after = retry_after


def build_query(search: PlaceSearch) -> str:
    """Overpass QL for the businesses of one trade around one area, with way centres."""
    area = _area(search)
    around = f"(around:{round(area.radius_km * 1000)},{area.lat:.6f},{area.lng:.6f})"
    statements = "".join(f"nwr{tag_filter}{around};" for tag_filter in tag_filters(search))
    return f"[out:json][timeout:{QUERY_TIMEOUT_SECONDS}];({statements});out center {RESULT_LIMIT};"


def tag_filters(search: PlaceSearch) -> list[str]:
    """The term's trade tags (else the plan's); a trade the table lacks is matched by name."""
    category = normalise_category([search.query.term])
    if category == OTHER:
        category = search.niche_category
    if category in OSM_TAGS:
        return [_ql_filter(tag_filter) for tag_filter in OSM_TAGS[category]]
    pattern = _name_pattern(search.query.term)
    return [f'["name"~"{pattern}",i]["{key}"]' for key in BUSINESS_KEYS]


def _ql_filter(tag_filter: str) -> str:
    tags = (tag.split("=") for tag in tag_filter.split("&"))
    return "".join(f'["{key}"="{value}"]' for key, value in tags)


def _name_pattern(term: str) -> str:
    # Punctuation matches any character: the pattern never needs escaping, so a term cannot end
    # the quoted string or change the regular expression.
    return "".join(char if char.isalnum() or char in " -'" else "." for char in term.strip())


def _area(search: PlaceSearch) -> Area:
    if search.area is None:
        msg = (
            f"{search.query.city} has no map position, which OpenStreetMap searches need; "
            "plan the search again"
        )
        raise OverpassError(msg)
    return search.area


def parse_elements(elements: list[RawElement], search: PlaceSearch) -> tuple[Place, ...]:
    parsed = (parse_element(element, search) for element in elements)
    return tuple(place for place in parsed if place is not None)


def parse_element(element: RawElement, search: PlaceSearch) -> Place | None:
    """One OSM element as a Place; None without a type, id or name to show."""
    kind, osm_id, tags = element.get("type"), element.get("id"), element.get("tags")
    if kind not in ELEMENT_TYPES or not isinstance(osm_id, int) or not isinstance(tags, dict):
        return None
    name = _tag(tags, "name")
    if name is None:
        return None
    position = element if kind == "node" else element.get("center")
    lat, lng = _coordinates(position if isinstance(position, dict) else {})
    return Place(
        place_id=None,
        osm_id=f"{kind}/{osm_id}",
        name=name,
        address=_address(tags, search.query.country),
        latitude=lat,
        longitude=lng,
        phone=_phone(tags),
        website=_website(tags),
        types=_types(tags),
        source="osm",
        source_query=search.query,
    )


def _tag(tags: dict[str, Any], key: str) -> str | None:
    value = tags.get(key)
    text = value.strip() if isinstance(value, str) else ""
    return text or None


def _first_value(tags: dict[str, Any], key: str) -> str | None:
    # OSM separates several values of one tag with semicolons.
    value = _tag(tags, key)
    if value is None:
        return None
    return value.split(";")[0].strip() or None


def _types(tags: dict[str, Any]) -> tuple[str, ...]:
    """The business tags' values ("plumber", "hairdresser"), read by categories.py; "yes" says
    nothing about the trade."""
    values = (_tag(tags, key) for key in BUSINESS_KEYS)
    return tuple(value for value in values if value is not None and value != "yes")


def _coordinates(position: dict[str, Any]) -> tuple[float | None, float | None]:
    lat, lng = position.get("lat"), position.get("lon")
    if not isinstance(lat, int | float) or not isinstance(lng, int | float):
        return None, None
    if not (math.isfinite(lat) and math.isfinite(lng)):
        return None, None
    return float(lat), float(lng)


def _address(tags: dict[str, Any], country: str) -> str:
    full = _tag(tags, "addr:full")
    if full is not None:
        return full
    number, street = _tag(tags, "addr:housenumber"), _tag(tags, "addr:street")
    parts = (number, street) if country in NUMBER_FIRST else (street, number)
    line = " ".join(part for part in parts if part)
    city, postcode = _tag(tags, "addr:city"), _tag(tags, "addr:postcode")
    town = (city, postcode) if country in NUMBER_FIRST else (postcode, city)
    locality = " ".join(part for part in town if part)
    return ", ".join(part for part in (line, locality) if part)


def _phone(tags: dict[str, Any]) -> str | None:
    return next((phone for key in PHONE_KEYS if (phone := _first_value(tags, key))), None)


def _website(tags: dict[str, Any]) -> str | None:
    """The tagged link most like a site the business owns, else its social page (D6)."""
    sites = [url for key in SITE_KEYS if (url := _first_value(tags, key))]
    social = [
        url
        for key, domain in SOCIAL_KEYS.items()
        if (value := _first_value(tags, key)) and (url := _profile_url(value, domain))
    ]
    links = [*sites, *social]
    owned = (url for url in links if classify_presence(url).label is Presence.HAS_SITE)
    return next(owned, links[0] if links else None)


def _profile_url(value: str, domain: str) -> str | None:
    """A link to the profile on `domain`; None for a link elsewhere, which is not a profile.

    Account names may contain dots ("joe.plumbing"), so only a link that names the network's
    host is read as a link.
    """
    link = value if "://" in value else f"https://{value}"
    host = (urlsplit(link).hostname or "").lower()
    if host == domain or host.endswith(f".{domain}"):
        return link
    if "://" in value or "/" in value:
        return None
    return f"https://www.{domain}/{value.removeprefix('@')}"


class OverpassSource:
    """A place source (see sources.py) over OpenStreetMap; every search is free.

    Instances are tried in order; one that fails with a server error hands the query to the
    next, and the one that answered is asked first from then on.
    """

    name: Literal["osm"] = "osm"

    def __init__(
        self,
        urls: Sequence[str],
        *,
        http: httpx2.AsyncClient,
        cache: SerperCache,
        rps: float = DEFAULT_RPS,
        clock: Clock = time.monotonic,
        sleep: Sleep = asyncio.sleep,
    ) -> None:
        if not urls:
            raise ValueError("OverpassSource needs at least one Overpass API URL")
        self._urls = tuple(urls)
        self._preferred = 0
        self._http = http
        # The Serper cache stores raw results by key; Overpass keys start with "overpass:".
        self._cache = cache
        self._sleep = sleep
        self._limiter = RateLimiter(rps, clock, sleep)

    async def search(self, search: PlaceSearch) -> SourceResult:
        query = build_query(search)
        key = f"overpass:{query}"
        cached = await self._cache.get(key)
        elements = cached
        if elements is None:
            elements = [_slim(element) for element in await self._fetch(query)]
            await self._cache.set(key, elements)
        truncated = len(elements) >= RESULT_LIMIT
        if truncated:
            log.info("overpass.capped", query=search.query.q, limit=RESULT_LIMIT)
        places = _nearest_first(parse_elements(elements, search), _area(search))
        return SourceResult(
            places=places, credits=0, cached=cached is not None, truncated=truncated
        )

    async def _fetch(self, query: str) -> list[RawElement]:
        last_error = _RetryableError("no attempt made")
        for attempt in range(1, MAX_ATTEMPTS + 1):
            for offset in range(len(self._urls)):
                index = (self._preferred + offset) % len(self._urls)
                try:
                    elements = await self._post(self._urls[index], query)
                except _RetryableError as exc:
                    log.warning("overpass.failed", url=self._urls[index], reason=str(exc))
                    last_error = exc
                    continue
                self._preferred = index
                return elements
            if attempt < MAX_ATTEMPTS:
                await self._sleep(max(_backoff(attempt), last_error.retry_after or 0.0))
        msg = (
            f"OpenStreetMap (Overpass) failed after {MAX_ATTEMPTS} attempts on "
            f"{len(self._urls)} instance(s): {last_error}. Try again later, or add another "
            "instance to OVERPASS_URL"
        )
        raise OverpassError(msg) from last_error

    async def _post(self, url: str, query: str) -> list[RawElement]:
        await self._limiter.wait()
        try:
            response = await self._http.post(
                url, data={"data": query}, headers={"User-Agent": USER_AGENT}
            )
        except httpx2.TransportError as exc:
            raise _RetryableError(f"network error ({type(exc).__name__})") from exc
        return _elements(response)


def _elements(response: httpx2.Response) -> list[RawElement]:
    status = response.status_code
    if status in RETRY_STATUSES:
        raise _RetryableError(f"HTTP {status}", _retry_after(response))
    if status >= 400:
        msg = f"Overpass refused the query (HTTP {status}): {response.text[:200]}"
        raise OverpassError(msg)
    try:
        body = response.json()
    except ValueError as exc:
        # Overpass reports runtime errors as an HTML page with status 200, even for JSON output.
        error = _page_error(response.text)
        if error is not None:
            raise _RetryableError(error) from exc
        raise OverpassError("Overpass returned a body that is not JSON") from exc
    if not isinstance(body, dict):
        raise OverpassError("Overpass returned JSON that is not an object")
    remark = body.get("remark")
    if isinstance(remark, str) and "runtime error" in remark:
        raise _RetryableError(remark[:200])
    elements = body.get("elements", [])
    if not isinstance(elements, list) or not all(isinstance(e, dict) for e in elements):
        raise OverpassError("Overpass returned malformed elements")
    return elements


def _page_error(page: str) -> str | None:
    """The error line of an Overpass HTML error page when it says the server was busy."""
    text = " ".join(re.sub(r"<[^>]+>", " ", page).split())
    lowered = text.casefold()
    marker = next((m for m in BUSY_MARKERS if m in lowered), None)
    if marker is None:
        return None
    start = lowered.find(marker)
    return text[start : start + 200]


def _retry_after(response: httpx2.Response) -> float | None:
    try:
        seconds = float(response.headers.get("Retry-After", ""))
    except ValueError:
        return None
    return (
        min(seconds, RETRY_AFTER_MAX_SECONDS) if math.isfinite(seconds) and seconds >= 0 else None
    )


def _nearest_first(places: tuple[Place, ...], area: Area) -> tuple[Place, ...]:
    """Closest to the centre first; places without a position last (sorted() is stable)."""

    def distance(place: Place) -> float:
        if place.latitude is None or place.longitude is None:
            return math.inf
        return distance_km((area.lat, area.lng), (place.latitude, place.longitude))

    return tuple(sorted(places, key=distance))


def _slim(element: RawElement) -> RawElement:
    """Only what parsing reads, so cached answers stay small (ways carry their node ids)."""
    return {field: element[field] for field in CACHED_FIELDS if field in element}


def _backoff(attempt: int) -> float:
    base = BACKOFF_BASE_SECONDS * 2 ** (attempt - 1)
    return float(base + random.uniform(0, base))  # noqa: S311 - jitter, not a secret
