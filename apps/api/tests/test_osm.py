import asyncio
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs

import httpx2
import pytest

from siteless.categories import CATEGORIES
from siteless.enrich import enrich
from siteless.models import Area, Presence, SearchQuery
from siteless.osm import (
    MAX_ATTEMPTS,
    RESULT_LIMIT,
    USER_AGENT,
    OverpassError,
    OverpassSource,
    build_query,
    parse_elements,
)
from siteless.osm_tags import OSM_TAGS
from siteless.serper import MemoryCache
from siteless.sources import PlaceSearch, PlaceSource

FIXTURE = Path(__file__).parents[1] / "fixtures" / "overpass" / "plumbers-laval.json"
URL = "https://overpass.test/api/interpreter"
LAVAL = Area(lat=45.57, lng=-73.69, radius_km=12)
QUERY = SearchQuery(term="plombier", city="Laval", region="QC", country="CA", language="fr")
SEARCH = PlaceSearch(query=QUERY, area=LAVAL, niche_category="plumber")


def fixture_body() -> dict[str, Any]:
    body: dict[str, Any] = json.loads(FIXTURE.read_text(encoding="utf-8"))
    return body


class Recorder:
    """A MockTransport handler that replies in turn and keeps what was sent."""

    def __init__(self, *responses: httpx2.Response) -> None:
        self.responses = list(responses)
        self.requests: list[httpx2.Request] = []

    def __call__(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        return self.responses.pop(0)

    def sent_queries(self) -> list[str]:
        return [parse_qs(r.content.decode())["data"][0] for r in self.requests]


def make_source(
    handler: Recorder,
    *,
    cache: MemoryCache | None = None,
    sleeps: list[float] | None = None,
    urls: tuple[str, ...] = (URL,),
) -> OverpassSource:
    async def sleep(seconds: float) -> None:
        if sleeps is not None:
            sleeps.append(seconds)
        await asyncio.sleep(0)

    return OverpassSource(
        urls,
        http=httpx2.AsyncClient(transport=httpx2.MockTransport(handler)),
        cache=cache or MemoryCache(),
        rps=1000,
        sleep=sleep,
    )


# Query building


def test_a_known_trade_searches_its_tags_around_the_city_centre() -> None:
    assert build_query(SEARCH) == (
        "[out:json][timeout:25];"
        '(nwr["craft"="plumber"](around:12000,45.570000,-73.690000););'
        "out center 500;"
    )


def test_a_term_with_its_own_category_wins_over_the_niche() -> None:
    search = SEARCH.model_copy(update={"query": QUERY.model_copy(update={"term": "barber"})})
    assert '(nwr["shop"="hairdresser"]["hairdresser"="barber"](around:' in build_query(search)
    assert 'nwr["shop"="barber"](around:' in build_query(search)


def test_an_unknown_trade_matches_business_names_instead() -> None:
    query = QUERY.model_copy(update={"term": "Glasbläser"})
    ql = build_query(PlaceSearch(query=query, area=LAVAL))
    assert 'nwr["name"~"Glasbläser",i]["craft"](around:12000,45.570000,-73.690000);' in ql
    assert 'nwr["name"~"Glasbläser",i]["shop"](around:' in ql


def test_punctuation_in_a_term_matches_any_character_and_cannot_break_out() -> None:
    query = QUERY.model_copy(update={"term": "x\"];out;\\ (o'k-zz)*"})
    ql = build_query(PlaceSearch(query=query, area=LAVAL))
    assert '["name"~"x...out.. .o\'k-zz..",i]' in ql
    assert 'x"' not in ql


def test_every_category_has_reviewed_osm_tags() -> None:
    assert set(OSM_TAGS) == set(CATEGORIES)
    for filters in OSM_TAGS.values():
        for tag_filter in filters:
            assert all(re.fullmatch(r"[a-z_:]+=[a-z_;]+", tag) for tag in tag_filter.split("&"))


# Parsing


def test_parses_named_businesses_into_places() -> None:
    places = parse_elements(fixture_body()["elements"], SEARCH)

    assert [p.osm_id for p in places] == [
        "node/9000000001",
        "way/9000000002",
        "node/9000000003",
        "node/9000000004",
        "relation/9000000006",
    ]
    assert {p.place_id for p in places} == {None}  # Google ids only
    first = places[0]
    assert first.name == "Plomberie Fictive Dubois"
    assert first.address == "2150 Boulevard des Laurentides, Laval H7M 2R1"
    assert (first.latitude, first.longitude) == (45.5902, -73.7151)
    assert (first.phone, first.website, first.types) == ("+1 450-555-0101", None, ("plumber",))
    assert (first.source, first.source_query, first.review_count) == ("osm", QUERY, 0)


def test_ways_and_relations_use_their_centre_and_the_first_phone() -> None:
    way = parse_elements(fixture_body()["elements"], SEARCH)[1]
    assert (way.latitude, way.longitude) == (45.5741, -73.7489)
    assert way.phone == "+1 450-555-0102"


def test_social_handles_become_profile_links() -> None:
    places = parse_elements(fixture_body()["elements"], SEARCH)
    assert places[1].website == "https://www.facebook.com/drainsimaginaires"
    assert places[4].website == "https://www.instagram.com/chauffeeaureve"
    assert places[4].address == "77 Rue Principale, Laval, QC"


def test_an_owned_site_wins_over_a_social_page_in_another_tag() -> None:
    places = parse_elements(fixture_body()["elements"], SEARCH)
    assert places[2].website == "https://aquainventee.example"
    assert places[3].website == "tuyauxfictifs.example"
    assert places[3].types == ()


def test_presence_follows_the_tags() -> None:
    leads = [enrich(p) for p in parse_elements(fixture_body()["elements"], SEARCH)]
    assert [lead.presence.label for lead in leads] == [
        Presence.NONE,
        Presence.SOCIAL_ONLY,
        Presence.HAS_SITE,
        Presence.HAS_SITE,
        Presence.SOCIAL_ONLY,
    ]
    assert leads[0].presence.signals == ("No website is tagged in OpenStreetMap.",)
    assert leads[0].category == "plumber"


@pytest.mark.parametrize(
    ("tags", "website"),
    [
        ({"contact:instagram": "joe.plumbing"}, "https://www.instagram.com/joe.plumbing"),
        ({"contact:instagram": "@joe.plumbing"}, "https://www.instagram.com/joe.plumbing"),
        ({"contact:facebook": "facebook.com/joe.plumbing"}, "https://facebook.com/joe.plumbing"),
        ({"contact:facebook": "https://m.facebook.com/joe"}, "https://m.facebook.com/joe"),
        ({"contact:instagram": "https://joeplumbing.example"}, None),
        (
            {"website": "https://www.facebook.com/joe", "contact:instagram": "joe.plumbing"},
            "https://www.facebook.com/joe",
        ),
    ],
)
def test_social_tags_only_ever_give_profile_links(
    tags: dict[str, str], website: str | None
) -> None:
    element = {"type": "node", "id": 1, "tags": {"name": "Joe Fictif", **tags}}
    (place,) = parse_elements([element], SEARCH)
    assert place.website == website
    assert enrich(place).presence.label is not Presence.HAS_SITE


def test_street_comes_before_the_number_where_addresses_are_written_so() -> None:
    query = QUERY.model_copy(update={"country": "DE"})
    tags = {
        "name": "Rohr Fiktiv",
        "addr:street": "Fiktivstraße",
        "addr:housenumber": "12",
        "addr:postcode": "10999",
        "addr:city": "Berlin",
    }
    element = {"type": "node", "id": 1, "lat": 52.5, "lon": 13.4, "tags": tags}
    (place,) = parse_elements([element], PlaceSearch(query=query, area=LAVAL))
    assert place.address == "Fiktivstraße 12, 10999 Berlin"


def test_elements_without_a_usable_id_or_tags_are_skipped() -> None:
    elements: list[dict[str, Any]] = [
        {"type": "node", "id": "x", "tags": {"name": "A"}},
        {"type": "area", "id": 3, "tags": {"name": "B"}},
        {"type": "node", "id": 4, "tags": "name=C"},
        {"type": "node", "id": 5, "tags": {"name": "  "}},
    ]
    assert parse_elements(elements, SEARCH) == ()


# Requests, retries and the cache


async def test_posts_the_query_with_a_descriptive_user_agent() -> None:
    recorder = Recorder(httpx2.Response(200, json=fixture_body()))
    source: PlaceSource = make_source(recorder)

    result = await source.search(SEARCH)

    assert source.name == "osm"
    assert (len(result.places), result.credits, result.cached) == (5, 0, False)
    (request,) = recorder.requests
    assert str(request.url) == URL
    assert request.headers["User-Agent"] == USER_AGENT
    assert USER_AGENT.startswith("siteless/")
    assert recorder.sent_queries() == [build_query(SEARCH)]


async def test_the_same_query_is_answered_from_the_cache() -> None:
    cache = MemoryCache()
    await make_source(Recorder(httpx2.Response(200, json=fixture_body())), cache=cache).search(
        SEARCH
    )
    again = await make_source(Recorder(), cache=cache).search(SEARCH)
    assert (len(again.places), again.cached) == (5, True)


async def test_the_cache_keeps_only_what_parsing_needs() -> None:
    cache = MemoryCache()
    await make_source(Recorder(httpx2.Response(200, json=fixture_body())), cache=cache).search(
        SEARCH
    )
    (stored,) = cache._entries.values()
    assert all(set(element) <= {"type", "id", "lat", "lon", "center", "tags"} for element in stored)


@pytest.mark.parametrize("status", [429, 502, 503, 504])
async def test_busy_server_answers_are_retried_with_growing_waits(status: int) -> None:
    recorder = Recorder(
        httpx2.Response(status), httpx2.Response(status), httpx2.Response(200, json=fixture_body())
    )
    sleeps: list[float] = []
    result = await make_source(recorder, sleeps=sleeps).search(SEARCH)
    assert len(result.places) == 5
    assert len(recorder.requests) == 3
    backoffs = [seconds for seconds in sleeps if seconds >= 1]  # not the rate limiter's
    assert len(backoffs) == 2
    assert backoffs[1] > backoffs[0] >= 2.0


async def test_a_runtime_error_remark_is_retried() -> None:
    remark = {"elements": [], "remark": 'runtime error: Query timed out in "query" at line 1'}
    recorder = Recorder(
        httpx2.Response(200, json=remark), httpx2.Response(200, json=fixture_body())
    )
    result = await make_source(recorder).search(SEARCH)
    assert len(result.places) == 5


async def test_gives_up_after_the_last_attempt_and_says_what_to_do() -> None:
    recorder = Recorder(*(httpx2.Response(504) for _ in range(MAX_ATTEMPTS)))
    with pytest.raises(OverpassError, match="OVERPASS_URL"):
        await make_source(recorder).search(SEARCH)
    assert len(recorder.requests) == MAX_ATTEMPTS


async def test_network_errors_are_retried() -> None:
    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise httpx2.ConnectError("refused", request=request)
        return httpx2.Response(200, json=fixture_body())

    source = OverpassSource(
        [URL],
        http=httpx2.AsyncClient(transport=httpx2.MockTransport(handler)),
        cache=MemoryCache(),
        rps=1000,
        sleep=lambda _: asyncio.sleep(0),
    )
    assert len((await source.search(SEARCH)).places) == 5


async def test_a_refused_query_is_reported_without_retrying() -> None:
    recorder = Recorder(httpx2.Response(400, text="Error: line 1: parse error"))
    with pytest.raises(OverpassError, match="parse error"):
        await make_source(recorder).search(SEARCH)
    assert len(recorder.requests) == 1


@pytest.mark.parametrize("body", ["<html>", "[]", '{"elements": [1]}'])
async def test_malformed_answers_are_reported(body: str) -> None:
    with pytest.raises(OverpassError, match="Overpass returned"):
        await make_source(Recorder(httpx2.Response(200, text=body))).search(SEARCH)


async def test_a_city_without_a_map_position_cannot_be_searched() -> None:
    recorder = Recorder()
    with pytest.raises(OverpassError, match="plan the search again"):
        await make_source(recorder).search(PlaceSearch(query=QUERY))
    assert recorder.requests == []


RUNTIME_ERROR_PAGE = """<?xml version="1.0" encoding="UTF-8"?>
<html><head><title>OSM3S Response</title></head><body>
<p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 2 No such file or
directory /opt/osm/db//osm3s_osm_base Unix_Socket::7 </p></body></html>"""


async def test_a_runtime_error_page_is_retried() -> None:
    page = httpx2.Response(200, text=RUNTIME_ERROR_PAGE, headers={"Content-Type": "text/html"})
    recorder = Recorder(page, httpx2.Response(200, json=fixture_body()))
    result = await make_source(recorder).search(SEARCH)
    assert len(result.places) == 5
    assert len(recorder.requests) == 2


async def test_retry_after_is_honoured() -> None:
    busy = httpx2.Response(429, headers={"Retry-After": "9"})
    sleeps: list[float] = []
    recorder = Recorder(busy, httpx2.Response(200, json=fixture_body()))
    await make_source(recorder, sleeps=sleeps).search(SEARCH)
    assert max(sleeps) == 9


async def test_a_broken_instance_fails_over_to_the_next_and_stays_there() -> None:
    page = httpx2.Response(200, text=RUNTIME_ERROR_PAGE)
    ok = httpx2.Response(200, json=fixture_body())
    recorder = Recorder(page, ok, ok)
    sleeps: list[float] = []
    second = "https://second.test/api/interpreter"
    source = make_source(recorder, sleeps=sleeps, urls=(URL, second))

    await source.search(SEARCH)
    other = SEARCH.model_copy(update={"query": QUERY.model_copy(update={"term": "electrician"})})
    await source.search(other)

    assert [str(r.url) for r in recorder.requests] == [URL, second, second]
    assert not [seconds for seconds in sleeps if seconds >= 1]


async def test_a_refused_query_is_not_sent_to_other_instances() -> None:
    recorder = Recorder(httpx2.Response(400, text="Error: line 1: parse error"))
    with pytest.raises(OverpassError, match="parse error"):
        await make_source(recorder, urls=(URL, "https://second.test/api/interpreter")).search(
            SEARCH
        )
    assert len(recorder.requests) == 1


async def test_a_capped_answer_is_flagged_and_sorted_nearest_first() -> None:
    near = {"type": "node", "id": 1, "lat": 45.571, "lon": -73.691, "tags": {"name": "Près"}}
    far = {"type": "node", "id": 2, "lat": 45.65, "lon": -73.8, "tags": {"name": "Loin"}}
    unplaced = {"type": "way", "id": 3, "tags": {"name": "Sans position"}}
    filler = [{"type": "node", "id": 10 + i, "tags": {}} for i in range(RESULT_LIMIT - 3)]
    body = {"elements": [unplaced, far, near, *filler]}
    result = await make_source(Recorder(httpx2.Response(200, json=body))).search(SEARCH)
    assert result.truncated
    assert [p.name for p in result.places] == ["Près", "Loin", "Sans position"]


async def test_an_answer_under_the_cap_is_not_flagged() -> None:
    result = await make_source(Recorder(httpx2.Response(200, json=fixture_body()))).search(SEARCH)
    assert not result.truncated
