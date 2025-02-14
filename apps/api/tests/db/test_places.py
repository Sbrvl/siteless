"""The places explorer over a real Postgres: filters, counts, keyset pages and place detail."""

from uuid import UUID

import pytest

from siteless.db.leads import PlaceChanges, update_places
from siteless.db.places import (
    BBox,
    CursorError,
    Near,
    PlaceFilters,
    PlaceSort,
    count_places,
    encode_cursor,
    get_place,
    search_places,
    status_condition,
)
from siteless.db.pool import Conn
from siteless.db.queue import enqueue_run
from siteless.db.repo import upsert_leads
from siteless.models import (
    Lead,
    LeadScore,
    PhoneInfo,
    Place,
    PlaceStatus,
    Presence,
    PresenceVerdict,
    SearchQuery,
)

LAVAL = BBox(west=-73.9, south=45.5, east=-73.5, north=45.7)


def lead(
    name: str,
    *,
    lat: float | None = 45.6,
    lng: float | None = -73.7,
    presence: Presence = Presence.NONE,
    score: int = 50,
    rating: float | None = None,
    reviews: int = 0,
    address: str | None = None,
    country: str = "CA",
) -> Lead:
    query = SearchQuery(term="plumber", city="Laval", region="QC", country=country)
    place = Place(
        place_id=f"P-{name}",
        name=name,
        address=address or f"{len(name)} Rue Fictive, Laval, QC",
        latitude=lat,
        longitude=lng,
        rating=rating,
        review_count=reviews,
        source_query=query,
    )
    return Lead(
        place=place,
        website=None if presence is not Presence.HAS_SITE else "https://example.com",
        presence=PresenceVerdict(label=presence, signals=()),
        phone=PhoneInfo(e164=None, valid=False),
        category="plumber",
        score=LeadScore(score=score, reasons=(f"score {score}",)),
    )


async def store(conn: Conn, *leads: Lead, niche: str = "plumber") -> UUID:
    run = await enqueue_run(conn, niche, "Laval", "CA", {}, {})
    await upsert_leads(conn, run, leads)
    return run


async def names(conn: Conn, filters: PlaceFilters | None = None, **options: object) -> list[str]:
    places, _ = await search_places(conn, filters or PlaceFilters(), **options)  # type: ignore[arg-type]
    return [place.name for place in places]


async def test_leads_by_default_and_any_adds_places_with_a_site(conn: Conn) -> None:
    await store(
        conn,
        lead("No Site", score=80),
        lead("Social", presence=Presence.SOCIAL_ONLY, score=60),
        lead("Has Site", presence=Presence.HAS_SITE, score=5),
    )
    assert await names(conn) == ["No Site", "Social"]
    assert await names(conn, PlaceFilters(presence="any")) == ["No Site", "Social", "Has Site"]
    assert await names(conn, PlaceFilters(presence="has_site")) == ["Has Site"]


async def test_bbox_keeps_places_inside_and_drops_places_without_coordinates(
    conn: Conn,
) -> None:
    await store(
        conn,
        lead("Inside"),
        lead("Outside", lat=46.8, lng=-71.2),
        lead("Nowhere", lat=None, lng=None),
    )
    assert await names(conn, PlaceFilters(bbox=LAVAL)) == ["Inside"]
    assert sorted(await names(conn)) == ["Inside", "Nowhere", "Outside"]


async def test_bbox_across_the_antimeridian_is_split(conn: Conn) -> None:
    await store(
        conn,
        lead("Fiji", lat=-17.7, lng=178.0, country="FJ"),
        lead("Samoa", lat=-13.8, lng=-172.1, country="WS"),
        lead("Greenwich", lat=-15.0, lng=0.0),
    )
    pacific = BBox(west=170.0, south=-20.0, east=-170.0, north=-10.0)
    assert sorted(await names(conn, PlaceFilters(bbox=pacific))) == ["Fiji", "Samoa"]


async def test_bbox_rejects_south_above_north() -> None:
    with pytest.raises(ValueError, match="above north"):
        BBox(west=0, south=10, east=1, north=5)


async def test_status_filter(conn: Conn) -> None:
    await store(conn, lead("Called"), lead("Fresh"))
    places, _ = await search_places(conn, PlaceFilters())
    (called,) = [place for place in places if place.name == "Called"]
    await update_places(conn, [called.id], PlaceChanges(status=PlaceStatus.CONTACTED))

    assert await names(conn, PlaceFilters(status=PlaceStatus.CONTACTED)) == ["Called"]
    assert await names(conn, PlaceFilters(status=PlaceStatus.NEW)) == ["Fresh"]


async def test_text_search_matches_name_address_and_close_spellings(conn: Conn) -> None:
    await store(
        conn,
        lead("Plomberie Dubois", address="12 Rue Fictive, Laval, QC"),
        lead("Toiture Gagnon", address="88 Boulevard Imaginaire, Laval, QC"),
    )
    assert await names(conn, PlaceFilters(q="dubois")) == ["Plomberie Dubois"]
    assert await names(conn, PlaceFilters(q="imaginaire")) == ["Toiture Gagnon"]
    assert await names(conn, PlaceFilters(q="plomberie duboiss")) == ["Plomberie Dubois"]
    assert await names(conn, PlaceFilters(q="%")) == []
    assert sorted(await names(conn, PlaceFilters(q="   "))) == [
        "Plomberie Dubois",
        "Toiture Gagnon",
    ]


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("score", ["B", "A", "C"]),
        ("rating", ["A", "C", "B"]),
        ("reviews", ["C", "B", "A"]),
        ("name", ["A", "B", "C"]),
    ],
)
async def test_sorts_put_missing_values_last(
    conn: Conn, sort: PlaceSort, expected: list[str]
) -> None:
    await store(
        conn,
        lead("A", score=50, rating=4.9, reviews=1),
        lead("B", score=90, rating=None, reviews=10),
        lead("C", score=10, rating=3.0, reviews=100),
    )
    assert await names(conn, sort=sort) == expected


async def test_distance_sort_measures_from_near_and_puts_unplaced_last(conn: Conn) -> None:
    await store(
        conn,
        lead("Far", lat=45.70, lng=-73.50),
        lead("Unplaced", lat=None, lng=None),
        lead("Close", lat=45.601, lng=-73.701),
    )
    near = Near(lat=45.6, lng=-73.7)
    assert await names(conn, sort="distance", near=near) == ["Close", "Far", "Unplaced"]
    with pytest.raises(ValueError, match="near"):
        await search_places(conn, PlaceFilters(), sort="distance")


@pytest.mark.parametrize("sort", ["score", "rating", "reviews", "name", "distance"])
async def test_keyset_pages_cover_every_place_once(conn: Conn, sort: PlaceSort) -> None:
    # Ties on every sort value, so pages must fall back to the id to stay stable.
    await store(
        conn,
        *(
            lead(f"Place {i:02}", score=50 + i % 2, rating=None if i % 3 else 4.5, lat=45.6)
            for i in range(11)
        ),
    )
    near = Near(lat=45.6, lng=-73.7)
    seen: list[str] = []
    cursor = None
    while True:
        page, cursor = await search_places(
            conn, PlaceFilters(), sort=sort, near=near, limit=4, cursor=cursor
        )
        seen += [place.name for place in page]
        if cursor is None:
            break
    assert sorted(seen) == [f"Place {i:02}" for i in range(11)]
    assert len(seen) == 11
    assert seen == await names(conn, sort=sort, near=near, limit=500)


async def test_a_full_last_page_has_no_cursor(conn: Conn) -> None:
    await store(conn, lead("A"), lead("B"))
    _, cursor = await search_places(conn, PlaceFilters(), limit=2)
    assert cursor is None


@pytest.mark.parametrize("cursor", ["not base64!", "e30", "W10", "eyJzb3J0IjogInNjb3JlIn0"])
async def test_a_cursor_this_api_did_not_issue_is_refused(conn: Conn, cursor: str) -> None:
    with pytest.raises(CursorError, match="leave it out"):
        await search_places(conn, PlaceFilters(), cursor=cursor)


async def test_a_cursor_from_another_sort_is_refused(conn: Conn) -> None:
    cursor = encode_cursor("rating", None, 4.5, 1)
    with pytest.raises(CursorError, match="another sort"):
        await search_places(conn, PlaceFilters(), sort="score", cursor=cursor)


async def test_counts_use_every_filter_including_the_bbox(conn: Conn) -> None:
    await store(
        conn,
        lead("A"),
        lead("B", presence=Presence.SOCIAL_ONLY),
        lead("C", presence=Presence.HAS_SITE),
        lead("Far", lat=46.8, lng=-71.2),
    )
    counts = await count_places(conn, PlaceFilters(bbox=LAVAL, presence="any"))
    assert counts.total == 3
    assert counts.presence == {
        Presence.NONE: 1,
        Presence.SOCIAL_ONLY: 1,
        Presence.HAS_SITE: 1,
    }
    assert counts.status[PlaceStatus.NEW] == 3
    assert counts.status[PlaceStatus.WON] == 0
    leads_only = await count_places(conn, PlaceFilters(bbox=LAVAL))
    assert (leads_only.total, leads_only.presence[Presence.HAS_SITE]) == (2, 0)


async def test_a_place_shows_the_latest_sighting_and_every_run_that_saw_it(conn: Conn) -> None:
    first = await store(conn, lead("Roy", score=40))
    second = await store(conn, lead("Roy", score=75), niche="plombier")
    (row,), _ = await search_places(conn, PlaceFilters())

    detail = await get_place(conn, row.id)

    assert detail is not None
    assert (detail.name, detail.score) == ("Roy", 75)
    assert [(run.run_id, run.score, run.is_new) for run in detail.runs] == [
        (second, 75, False),
        (first, 40, True),
    ]
    assert detail.runs[0].niche == "plombier"
    assert await get_place(conn, row.id + 1000) is None


@pytest.mark.parametrize(
    ("sort", "value", "place_pk"),
    [
        ("score", "abc", 1),
        ("score", 1e30, 1),
        ("score", 2.5, 1),
        ("reviews", 3_000_000_000, 1),
        ("rating", 1e300, 1),
        ("rating", "4.5", 1),
        ("name", 7, 1),
        ("distance", "far", 1),
        ("score", 50, 2**63),
    ],
)
async def test_a_tampered_cursor_value_is_refused_before_it_reaches_postgres(
    conn: Conn, sort: PlaceSort, value: object, place_pk: int
) -> None:
    near = Near(lat=45.6, lng=-73.7) if sort == "distance" else None
    cursor = encode_cursor(sort, near, value, place_pk)
    with pytest.raises(CursorError, match="leave it out"):
        await search_places(conn, PlaceFilters(), sort=sort, near=near, cursor=cursor)


def test_the_status_filter_reads_skipped_as_lost() -> None:
    assert status_condition("skipped")[1] == {"status": PlaceStatus.LOST}
    assert status_condition(PlaceStatus.MEETING)[1] == {"status": PlaceStatus.MEETING}
