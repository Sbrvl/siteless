import asyncio
import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx2
import pytest

from siteless.fixtures import replay_transport
from siteless.models import Area, SearchQuery
from siteless.serper import (
    MAPS_CREDITS_PER_REQUEST,
    MAX_ATTEMPTS,
    RETRY_AFTER_MAX_SECONDS,
    MemoryCache,
    SerperAuthError,
    SerperClient,
    SerperError,
    cache_key,
    map_position,
    parse_place,
)
from siteless.sources import PlaceSearch, PlaceSource, SourceRejectedError

FIXTURES = Path(__file__).parents[1] / "fixtures" / "serper"
PLUMBER = SearchQuery(term="plumber", city="Laval", region="QC", country="CA")
AREA = SearchQuery(
    term="plumber",
    city="Laval",
    region="QC",
    country="CA",
    area=Area(lat=45.6, lng=-73.7, radius_km=5),
)
Handler = Callable[[httpx2.Request], httpx2.Response]


class FakeTime:
    """A clock that only moves when the code under test sleeps."""

    def __init__(self) -> None:
        self.now = 0.0
        self.sleeps: list[float] = []

    def clock(self) -> float:
        return self.now

    async def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += seconds
        await asyncio.sleep(0)  # yield like a real sleep, so concurrent callers interleave


def make_client(
    handler: Handler | httpx2.MockTransport,
    *,
    rps: float = 1000.0,
    cache: MemoryCache | None = None,
    time: FakeTime | None = None,
) -> SerperClient:
    transport = (
        handler if isinstance(handler, httpx2.MockTransport) else httpx2.MockTransport(handler)
    )
    time = time or FakeTime()
    return SerperClient(
        "test-key",
        http=httpx2.AsyncClient(transport=transport),
        rps=rps,
        cache=cache or MemoryCache(),
        clock=time.clock,
        sleep=time.sleep,
    )


def places_response(*places: dict[str, Any], credits: int | None = None) -> httpx2.Response:
    body: dict[str, Any] = {"places": list(places)}
    if credits is not None:
        body["credits"] = credits
    return httpx2.Response(200, json=body)


async def test_parses_fixture_into_places() -> None:
    client = make_client(replay_transport(FIXTURES))
    result = await client.search_maps(PLUMBER)

    assert len(result.places) == 8
    first = result.places[0]
    assert first.name == "Plomberie Dubois Inc."
    assert first.place_id == "ChIJsynthetic0000000001"
    assert first.review_count == 132
    assert first.rating == 4.8
    assert first.types == ("Plumber",)
    assert first.source_query == PLUMBER
    assert result.credits == 3
    assert result.cached is False


async def test_sends_query_and_key_to_maps_endpoint() -> None:
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return places_response()

    query = SearchQuery(
        term="plombier", city="Laval", region="QC", country="CA", language="fr", page=2
    )
    await make_client(handler).search_maps(query)

    (request,) = seen
    assert str(request.url) == "https://google.serper.dev/maps"
    assert request.headers["X-API-KEY"] == "test-key"
    assert json.loads(request.content) == {
        "q": "plombier Laval, QC",
        "gl": "ca",
        "hl": "en",
        "page": 2,
    }


async def test_searches_the_query_country_with_the_term_in_its_own_language() -> None:
    seen: list[dict[str, Any]] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(json.loads(request.content))
        return places_response()

    query = SearchQuery(
        term="水道修理", city="大阪市", region="大阪府", country="JP", language="ja"
    )
    await make_client(handler).search_maps(query)

    # Results come back with English category labels, so categories.py reads every country.
    assert seen == [{"q": "水道修理 大阪市, 大阪府", "gl": "jp", "hl": "en", "page": 1}]


def test_query_text_skips_a_region_that_repeats_the_city_or_is_empty() -> None:
    berlin = SearchQuery(term="Klempner", city="Berlin", region="berlin", country="DE")

    assert berlin.q == "Klempner Berlin"
    assert berlin.model_copy(update={"region": ""}).q == "Klempner Berlin"


def test_parse_place_tolerates_missing_and_messy_fields() -> None:
    place = parse_place(
        {"title": "Robinet Royal", "ratingCount": "1,204", "rating": "4.5", "website": "  "},
        PLUMBER,
    )
    assert place is not None
    assert place.address == ""
    assert place.place_id is None
    assert place.website is None
    assert place.review_count == 1204
    assert place.rating == 4.5
    assert place.types == ()


def test_parse_place_falls_back_to_type_and_category() -> None:
    by_type = parse_place({"title": "A", "type": "Plumber"}, PLUMBER)
    by_category = parse_place({"title": "B", "category": "Electrician"}, PLUMBER)
    assert by_type is not None
    assert by_type.types == ("Plumber",)
    assert by_category is not None
    assert by_category.types == ("Electrician",)


def test_parse_place_wraps_a_single_string_type() -> None:
    place = parse_place({"title": "A", "types": "Plumber"}, PLUMBER)
    assert place is not None
    assert place.types == ("Plumber",)


def test_parse_place_ignores_types_that_are_not_a_list() -> None:
    place = parse_place({"title": "A", "types": 5, "type": "Plumber"}, PLUMBER)
    assert place is not None
    assert place.types == ("Plumber",)


@pytest.mark.parametrize("rating", ["nan", "inf", "-inf"])
def test_parse_place_drops_non_finite_numbers(rating: str) -> None:
    place = parse_place({"title": "A", "rating": rating, "latitude": rating}, PLUMBER)
    assert place is not None
    assert place.rating is None
    assert place.latitude is None


def test_parse_place_skips_entries_without_a_name() -> None:
    assert parse_place({"address": "1 Rue X"}, PLUMBER) is None


def test_parse_place_keeps_a_real_website() -> None:
    place = parse_place({"title": "A", "website": " https://a.ca/ "}, PLUMBER)
    assert place is not None
    assert place.website == "https://a.ca/"


async def test_falls_back_to_constant_when_response_has_no_credits() -> None:
    client = make_client(lambda _: places_response())
    result = await client.search_maps(PLUMBER)
    assert result.credits == MAPS_CREDITS_PER_REQUEST
    assert client.credits_used == MAPS_CREDITS_PER_REQUEST


async def test_uses_credits_reported_by_serper() -> None:
    client = make_client(lambda _: places_response(credits=1))
    await client.search_maps(PLUMBER)
    assert client.credits_used == 1


@pytest.mark.parametrize("reported", [None, 3.5, -1, "3", True])
async def test_falls_back_to_constant_when_credits_are_unusable(reported: object) -> None:
    body = {"places": [], "credits": reported}
    client = make_client(lambda _: httpx2.Response(200, json=body))
    result = await client.search_maps(PLUMBER)
    assert result.credits == MAPS_CREDITS_PER_REQUEST
    assert client.credits_used == MAPS_CREDITS_PER_REQUEST


async def test_accepts_whole_float_credits() -> None:
    body = {"places": [], "credits": 1.0}
    client = make_client(lambda _: httpx2.Response(200, json=body))
    await client.search_maps(PLUMBER)
    assert client.credits_used == 1


@pytest.mark.parametrize("places", [["bad"], {"a": 1}, "oops", [{"title": "A"}, 7]])
async def test_malformed_places_are_an_error_and_not_cached(places: object) -> None:
    cache = MemoryCache()
    client = make_client(lambda _: httpx2.Response(200, json={"places": places}), cache=cache)
    with pytest.raises(SerperError, match="malformed places"):
        await client.search_maps(PLUMBER)
    assert await cache.get(cache_key(PLUMBER)) is None


async def test_429_waits_at_least_retry_after() -> None:
    responses = iter([httpx2.Response(429, headers={"Retry-After": "7"}), places_response()])
    time = FakeTime()
    await make_client(lambda _: next(responses), time=time).search_maps(PLUMBER)
    assert time.sleeps == [7.0]


async def test_retry_after_is_capped() -> None:
    responses = iter([httpx2.Response(429, headers={"Retry-After": "86400"}), places_response()])
    time = FakeTime()
    await make_client(lambda _: next(responses), time=time).search_maps(PLUMBER)
    assert time.sleeps == [RETRY_AFTER_MAX_SECONDS]


async def test_retries_429_then_succeeds() -> None:
    responses = iter([httpx2.Response(429), places_response({"title": "A"}, credits=3)])
    time = FakeTime()
    client = make_client(lambda _: next(responses), time=time)

    result = await client.search_maps(PLUMBER)

    assert [p.name for p in result.places] == ["A"]
    assert client.credits_used == 3
    assert len(time.sleeps) == 1
    assert 0.5 <= time.sleeps[0] <= 1.0


async def test_retries_timeouts_and_server_errors() -> None:
    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise httpx2.ReadTimeout("slow", request=request)
        if calls == 2:
            return httpx2.Response(503)
        return places_response()

    await make_client(handler).search_maps(PLUMBER)
    assert calls == 3


async def test_gives_up_after_max_attempts() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(500)

    time = FakeTime()
    client = make_client(handler, time=time)
    with pytest.raises(SerperError, match=f"{MAX_ATTEMPTS} attempts"):
        await client.search_maps(PLUMBER)

    assert calls == MAX_ATTEMPTS
    assert client.credits_used == 0
    backoffs = time.sleeps
    assert len(backoffs) == MAX_ATTEMPTS - 1
    assert backoffs[2] > backoffs[0]


@pytest.mark.parametrize("status", [401, 403])
async def test_auth_failure_fails_fast(status: int) -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(status)

    with pytest.raises(SerperAuthError, match="SERPER_API_KEY"):
        await make_client(handler).search_maps(PLUMBER)
    assert calls == 1


async def test_bad_request_is_not_retried() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(400, text="Query not allowed")

    with pytest.raises(SerperError, match="Query not allowed"):
        await make_client(handler).search_maps(PLUMBER)
    assert calls == 1


async def test_non_json_body_is_an_error() -> None:
    with pytest.raises(SerperError, match="JSON"):
        await make_client(lambda _: httpx2.Response(200, text="<html>")).search_maps(PLUMBER)


async def test_cache_hit_costs_zero_credits() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return places_response({"title": "A"}, credits=3)

    client = make_client(handler)
    await client.search_maps(PLUMBER)
    again = await client.search_maps(PLUMBER)

    assert calls == 1
    assert again.cached is True
    assert again.credits == 0
    assert [p.name for p in again.places] == ["A"]
    assert client.credits_used == 3


async def test_cache_key_separates_country_and_page_but_not_the_term_label() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return places_response()

    client = make_client(handler)
    await client.search_maps(PLUMBER)
    # Same request on the wire (hl is always en), so the language label shares the cache entry.
    await client.search_maps(PLUMBER.model_copy(update={"language": "fr"}))
    await client.search_maps(PLUMBER.model_copy(update={"country": "US"}))
    await client.search_maps(PLUMBER.model_copy(update={"page": 2}))
    assert calls == 3
    assert cache_key(PLUMBER) == "maps:ca:en:1:plumber laval, qc"


async def test_requests_respect_the_rate_limit() -> None:
    sent_at: list[float] = []
    time = FakeTime()

    def handler(_: httpx2.Request) -> httpx2.Response:
        sent_at.append(time.now)
        return places_response()

    client = make_client(handler, rps=2.0, time=time)
    for page in (1, 2, 3, 4):
        await client.search_maps(PLUMBER.model_copy(update={"page": page}))

    assert sent_at == [0.0, 0.5, 1.0, 1.5]


async def test_concurrent_requests_respect_the_rate_limit() -> None:
    sent_at: list[float] = []
    time = FakeTime()

    def handler(_: httpx2.Request) -> httpx2.Response:
        sent_at.append(time.now)
        return places_response()

    client = make_client(handler, rps=2.0, time=time)
    await asyncio.gather(
        *(client.search_maps(PLUMBER.model_copy(update={"page": p})) for p in (1, 2, 3, 4))
    )

    assert sorted(sent_at) == [0.0, 0.5, 1.0, 1.5]


async def test_rate_limit_spaces_requests_after_an_oversleep() -> None:
    """A late wake-up must push the next slot back, not let overdue requests fire together."""
    sent_at: list[float] = []
    time = FakeTime()

    async def late_sleep(seconds: float) -> None:
        await time.sleep(seconds + 0.2)

    def handler(_: httpx2.Request) -> httpx2.Response:
        sent_at.append(time.now)
        return places_response()

    client = SerperClient(
        "test-key",
        http=httpx2.AsyncClient(transport=httpx2.MockTransport(handler)),
        rps=2.0,
        cache=MemoryCache(),
        clock=time.clock,
        sleep=late_sleep,
    )
    await asyncio.gather(
        *(client.search_maps(PLUMBER.model_copy(update={"page": p})) for p in (1, 2, 3))
    )

    gaps = [b - a for a, b in zip(sorted(sent_at), sorted(sent_at)[1:], strict=False)]
    assert all(gap >= 0.5 - 1e-9 for gap in gaps)


async def test_concurrent_identical_searches_share_one_request() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return places_response({"title": "A"}, credits=3)

    client = make_client(handler)
    results = await asyncio.gather(*(client.search_maps(PLUMBER) for _ in range(3)))

    assert calls == 1
    assert client.credits_used == 3
    assert sorted(r.credits for r in results) == [0, 0, 3]
    assert [r.cached for r in results].count(False) == 1
    assert all([p.name for p in r.places] == ["A"] for r in results)


async def test_shared_request_failure_reaches_every_caller_and_is_not_kept() -> None:
    calls = 0

    def handler(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(400 if calls == 1 else 200, json={"places": []})

    client = make_client(handler)
    results = await asyncio.gather(
        client.search_maps(PLUMBER), client.search_maps(PLUMBER), return_exceptions=True
    )
    assert all(isinstance(r, SerperError) for r in results)
    assert (await client.search_maps(PLUMBER)).cached is False
    assert calls == 2


def test_replay_transport_returns_empty_places_for_unknown_queries() -> None:
    transport = replay_transport(FIXTURES)
    with httpx2.Client(transport=transport) as http:
        response = http.post(
            "https://google.serper.dev/maps",
            json={"q": "roofer Nowhere, ZZ", "gl": "ca", "hl": "en", "page": 1},
        )
    assert response.status_code == 200
    assert response.json()["places"] == []


async def test_fixtures_contain_a_cross_language_duplicate() -> None:
    client = make_client(replay_transport(FIXTURES))
    english = await client.search_maps(PLUMBER)
    french = await client.search_maps(
        SearchQuery(term="plombier", city="Laval", region="QC", country="CA", language="fr")
    )
    shared = {p.place_id for p in english.places} & {p.place_id for p in french.places}
    assert "ChIJsynthetic0000000001" in shared


async def test_is_a_place_source_that_searches_the_query_text() -> None:
    sent: list[dict[str, Any]] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        sent.append(json.loads(request.content))
        return places_response({"title": "Plomberie Fictive", "placeId": "p1"}, credits=3)

    source: PlaceSource = make_client(handler)
    circle = Area(lat=45.57, lng=-73.69, radius_km=12)
    result = await source.search(PlaceSearch(query=PLUMBER, area=circle, niche_category="x"))

    assert source.name == "serper"
    assert sent == [{"q": "plumber Laval, QC", "gl": "ca", "hl": "en", "page": 1}]
    assert (result.credits, result.cached, result.places[0].source) == (3, False, "serper")


def test_a_rejected_key_stops_every_source_run() -> None:
    assert issubclass(SerperAuthError, SourceRejectedError)


def test_parse_place_keeps_the_details_a_place_card_shows() -> None:
    place = parse_place(
        {
            "title": "Robinet Royal",
            "thumbnailUrl": "https://lh3.example.com/p/robinet.jpg",
            "openingHours": {"Monday": "8 AM-5 PM", "Sunday": " Closed "},
            "priceLevel": "$$",
            "description": "  Family plumbing shop.  ",
        },
        PLUMBER,
    )
    assert place is not None
    assert place.thumbnail_url == "https://lh3.example.com/p/robinet.jpg"
    assert place.opening_hours == {"Monday": "8 AM-5 PM", "Sunday": "Closed"}
    assert place.price_level == "$$"
    assert place.description == "Family plumbing shop."


@pytest.mark.parametrize(
    "thumbnail", ["javascript:alert(1)", "data:image/png;base64,AAAA", "//cdn.example.com/a", 7]
)
def test_parse_place_drops_a_thumbnail_that_is_not_a_web_url(thumbnail: object) -> None:
    place = parse_place({"title": "A", "thumbnailUrl": thumbnail}, PLUMBER)
    assert place is not None
    assert place.thumbnail_url is None


@pytest.mark.parametrize(
    "hours",
    [["Monday 8-5"], "Mon-Fri 8-5", {}, {"Monday": 8}, {"": "8-5"}, {"Monday": " "}],
)
def test_parse_place_drops_opening_hours_it_cannot_read(hours: object) -> None:
    place = parse_place({"title": "A", "openingHours": hours}, PLUMBER)
    assert place is not None
    assert place.opening_hours is None


def test_parse_place_keeps_the_readable_days_of_partly_messy_hours() -> None:
    place = parse_place(
        {"title": "A", "openingHours": {"Monday": "9-5", "Tuesday": None, "7": "x"}}, PLUMBER
    )
    assert place is not None
    assert place.opening_hours == {"Monday": "9-5", "7": "x"}


def test_parse_place_caps_a_long_description() -> None:
    place = parse_place({"title": "A", "description": "word " * 1000}, PLUMBER)
    assert place is not None
    assert place.description is not None
    assert len(place.description) <= 1000


def test_parse_place_reads_a_numeric_price_level_as_currency_signs() -> None:
    place = parse_place({"title": "A", "priceLevel": 3}, PLUMBER)
    assert place is not None
    assert place.price_level == "$$$"


async def test_an_area_search_sends_the_map_position_and_no_city_name() -> None:
    seen: list[dict[str, Any]] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(json.loads(request.content))
        return places_response()

    await make_client(handler).search_maps(AREA)

    position = "@45.600000,-73.700000,12z"
    assert seen == [{"q": "plumber", "gl": "ca", "hl": "en", "page": 1, "ll": position}]


def test_cache_key_of_an_area_search_carries_its_position() -> None:
    assert cache_key(AREA) == "maps:ca:en:1:@45.600000,-73.700000,12z:plumber"
    wider = AREA.model_copy(update={"area": Area(lat=45.6, lng=-73.7, radius_km=40)})
    assert cache_key(AREA) != cache_key(wider)


@pytest.mark.parametrize("radius_km", [0.4, 50.1])
def test_an_area_radius_is_half_a_km_to_50_km(radius_km: float) -> None:
    with pytest.raises(ValueError, match="radius_km"):
        Area(lat=0, lng=0, radius_km=radius_km)


@pytest.mark.parametrize(
    ("lat", "radius_km", "zoom"),
    [(0.0, 0.5, 16), (0.0, 5.0, 13), (0.0, 50.0, 10), (45.5, 5.0, 12), (60.0, 2.0, 13)],
)
def test_map_position_zooms_so_the_radius_spans_half_the_map(
    lat: float, radius_km: float, zoom: int
) -> None:
    area = Area(lat=lat, lng=10.0, radius_km=radius_km)
    assert map_position(area) == f"@{lat:.6f},10.000000,{zoom}z"


def test_map_position_zoom_stays_within_what_maps_render() -> None:
    assert map_position(Area(lat=89.9, lng=0.0, radius_km=50.0)).endswith(",3z")
