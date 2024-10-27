from uuid import UUID

from siteless.db.leads import run_leads
from siteless.db.pool import Conn
from siteless.db.queue import enqueue_run
from siteless.db.repo import UpsertResult, upsert_leads
from siteless.enrich import enrich
from siteless.models import (
    Lead,
    LeadScore,
    PhoneInfo,
    Place,
    Presence,
    PresenceVerdict,
    SearchQuery,
    SourceName,
)


def lead(
    name: str,
    address: str = "123 rue Principale, Sherbrooke, QC",
    *,
    place_id: str | None = None,
    cid: str | None = None,
    city: str = "Sherbrooke",
    region: str = "QC",
    country: str = "CA",
    phone: str | None = None,
    details: dict[str, object] | None = None,
) -> Lead:
    query = SearchQuery(term="plombier", city=city, region=region, country=country, language="fr")
    place = Place(
        place_id=place_id,
        cid=cid,
        name=name,
        address=address,
        phone=phone,
        source_query=query,
        **(details or {}),
    )
    return Lead(
        place=place,
        website=None,
        presence=PresenceVerdict(label=Presence.NONE, signals=("No website listed",)),
        phone=PhoneInfo(e164=phone, valid=phone is not None),
        category="plumber",
        score=LeadScore(score=70, reasons=("No website",)),
    )


async def new_run(conn: Conn) -> UUID:
    return await enqueue_run(conn, "plombier", "QC", "CA", {}, {})


async def place_count(conn: Conn) -> int:
    cursor = await conn.execute("SELECT count(*) FROM places")
    row = await cursor.fetchone()
    assert row is not None
    return int(row[0])


async def test_similar_names_at_same_address_merge(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [lead("Plomberie Roy"), lead("Plomberie Roy Inc.")]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=1, merged=1)
    assert await place_count(conn) == 1


async def test_distinct_businesses_stay_distinct(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [lead("Plomberie Roy"), lead("Toiture Gagnon", "88 rue King Ouest, Sherbrooke, QC")]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_same_name_in_another_city_stays_distinct(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [lead("Plomberie Roy"), lead("Plomberie Roy", city="Magog")]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_exact_place_id_merges_despite_different_text(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [
        lead("Plomberie Roy", place_id="p1"),
        lead("PR Services", "9 rue Ailleurs", place_id="p1"),
    ]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=1, merged=1)


async def test_same_phone_in_same_city_merges(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [
        lead("Plomberie Roy", phone="+18195550101"),
        lead("Roy Plombier", "1 chemin Autre", phone="+18195550101"),
    ]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=1, merged=1)


async def test_second_run_marks_zero_new(conn: Conn) -> None:
    leads = [lead("Plomberie Roy", place_id="p1"), lead("Toiture Gagnon", "88 rue King")]
    first, second = await new_run(conn), await new_run(conn)
    assert await upsert_leads(conn, first, leads) == UpsertResult(new=2, merged=0)
    assert await upsert_leads(conn, second, leads) == UpsertResult(new=0, merged=2)
    cursor = await conn.execute(
        "SELECT count(*) FILTER (WHERE is_new), count(*) FROM run_places WHERE run_id = %s",
        (second,),
    )
    assert await cursor.fetchone() == (0, 2)


async def test_merge_updates_last_seen(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="p1")])
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="p1")])
    cursor = await conn.execute("SELECT last_seen_at > first_seen_at FROM places")
    assert await cursor.fetchone() == (True,)


SHARED_ADDRESS = "1200 rue King Ouest, Sherbrooke, QC J1H 1R6"


async def test_different_names_at_shared_address_stay_distinct(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [lead("Salon Marie", SHARED_ADDRESS), lead("Salon Julie", SHARED_ADDRESS)]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_different_place_ids_never_merge_on_phone(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [
        lead("Plomberie A", "1 rue X", place_id="p1", phone="+18195550101"),
        lead("Plomberie B", "2 rue Y", place_id="p2", phone="+18195550101"),
    ]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_different_place_ids_never_merge_on_name(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [lead("Plomberie Roy", place_id="p1"), lead("Plomberie Roy Inc.", place_id="p2")]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_different_cids_never_merge(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [lead("Plomberie Roy", cid="c1"), lead("Plomberie Roy Inc.", cid="c2")]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_place_id_match_wins_over_cid_match(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [lead("Toiture Gagnon", "88 rue King", cid="c1")])
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="p1")])
    both = lead("Plomberie Roy", place_id="p1", cid="c1")
    assert await upsert_leads(conn, run, [both]) == UpsertResult(new=0, merged=1)
    assert await place_count(conn) == 2


async def test_same_city_name_in_another_region_stays_distinct(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [
        lead("Plomberie Roy", "5 Main St", city="Richmond", region="QC", phone="+18195550101"),
        lead("Plomberie Roy", "5 Main St", city="Richmond", region="BC", phone="+18195550101"),
    ]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


async def test_same_address_and_phone_in_another_country_stays_distinct(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [
        lead("Salon Muster", "1 Main St", city="Richmond", region="", phone="+441614960000"),
        lead(
            "Salon Muster",
            "1 Main St",
            city="Richmond",
            region="",
            country="GB",
            phone="+441614960000",
        ),
    ]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)
    cursor = await conn.execute("SELECT country FROM places ORDER BY id")
    assert [row[0] for row in await cursor.fetchall()] == ["CA", "GB"]


async def test_merge_keeps_known_values_missing_from_latest_sighting(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="p1", phone="+18195550101")])
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="p1")])
    cursor = await conn.execute("SELECT phone, phone_e164 FROM places")
    assert await cursor.fetchone() == ("+18195550101", "+18195550101")


async def test_each_run_keeps_its_own_score_for_a_shared_place(conn: Conn) -> None:
    on_niche = lead("Plomberie Roy", place_id="ChIJroy")
    off_niche = on_niche.model_copy(
        update={"score": LeadScore(score=40, reasons=("Category is not electrician",))}
    )
    plumbers, electricians = await new_run(conn), await new_run(conn)
    await upsert_leads(conn, plumbers, [on_niche])
    await upsert_leads(conn, electricians, [off_niche])
    assert await place_count(conn) == 1
    [first] = await run_leads(conn, plumbers)
    [second] = await run_leads(conn, electricians)
    assert (first.score, first.reasons) == (70, ["No website"])
    assert (second.score, second.reasons) == (40, ["Category is not electrician"])
    assert await run_leads(conn, plumbers, min_score=50) == [first]
    assert await run_leads(conn, electricians, min_score=50) == []


def sighting(
    name: str,
    *,
    source: SourceName,
    phone: str | None = "+18195550101",
    website: str | None = None,
    address: str = "",
    place_id: str | None = None,
    osm_id: str | None = None,
    rating: float | None = None,
    review_count: int = 0,
    lat: float | None = None,
    lng: float | None = None,
) -> Lead:
    """A place as a source reports it, judged the way the runner judges it."""
    query = SearchQuery(term="plombier", city="Sherbrooke", region="QC", country="CA")
    place = Place(
        place_id=place_id,
        osm_id=osm_id,
        name=name,
        address=address,
        phone=phone,
        website=website,
        rating=rating,
        review_count=review_count,
        latitude=lat,
        longitude=lng,
        source=source,
        source_query=query,
    )
    return enrich(place, niche_category="plumber")


GOOGLE_ROY = sighting(
    "Plomberie Roy",
    source="serper",
    place_id="ChIJsynthetic1",
    website="https://plomberieroy.example",
    address="123 rue Principale, Sherbrooke, QC",
    rating=4.6,
    review_count=31,
)


async def stored(conn: Conn) -> list[dict[str, object]]:
    cursor = await conn.execute(
        "SELECT place_id, osm_id, source, name, address, website, presence, rating, review_count"
        " FROM places ORDER BY id"
    )
    columns = [column.name for column in cursor.description or []]
    return [dict(zip(columns, row, strict=True)) for row in await cursor.fetchall()]


async def test_each_place_records_its_source_and_osm_id(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [sighting("Plomberie Roy", source="osm", osm_id="node/1")])
    (row,) = await stored(conn)
    assert (row["place_id"], row["osm_id"], row["source"]) == (None, "node/1", "osm")


async def test_an_osm_sighting_never_takes_a_website_or_address_from_a_google_place(
    conn: Conn,
) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [GOOGLE_ROY])
    osm = sighting("Plomberie Roy", source="osm", osm_id="node/1")

    result = await upsert_leads(conn, run, [osm], niche_category="plumber")

    assert result == UpsertResult(new=0, merged=1)
    assert await stored(conn) == [
        {
            "place_id": "ChIJsynthetic1",
            "osm_id": "node/1",
            "source": "serper",
            "name": "Plomberie Roy",
            "address": "123 rue Principale, Sherbrooke, QC",
            "website": "https://plomberieroy.example",
            "presence": "has_site",
            "rating": 4.6,
            "review_count": 31,
        }
    ]
    (lead,) = await run_leads(conn, run)
    assert lead.score < 20  # judged as the business with a site, not as an OSM no-website lead


async def test_a_google_sighting_fills_an_osm_place_and_keeps_both_ids(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [sighting("Plomberie Roy", source="osm", osm_id="node/1")])
    await upsert_leads(conn, run, [GOOGLE_ROY])
    (row,) = await stored(conn)
    assert (row["place_id"], row["osm_id"], row["presence"]) == (
        "ChIJsynthetic1",
        "node/1",
        "has_site",
    )
    assert (row["rating"], row["review_count"], row["source"]) == (4.6, 31, "serper")


async def test_a_site_found_by_osm_upgrades_a_social_only_google_place(conn: Conn) -> None:
    run = await new_run(conn)
    google = sighting(
        "Plomberie Roy",
        source="serper",
        place_id="ChIJsynthetic1",
        website="https://www.facebook.com/plomberieroy",
    )
    await upsert_leads(conn, run, [google])
    osm = sighting(
        "Plomberie Roy", source="osm", osm_id="node/1", website="https://plomberieroy.example"
    )
    await upsert_leads(conn, run, [osm])
    (row,) = await stored(conn)
    assert (row["presence"], row["website"]) == ("has_site", "https://plomberieroy.example")


async def test_another_business_sharing_the_phone_is_not_absorbed(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [GOOGLE_ROY])
    other = sighting("Toiture Gagnon", source="osm", osm_id="node/2")
    assert await upsert_leads(conn, run, [other]) == UpsertResult(new=1, merged=0)


async def test_the_same_name_far_away_is_not_merged_across_sources(conn: Conn) -> None:
    run = await new_run(conn)
    near = GOOGLE_ROY.model_copy(
        update={
            "place": GOOGLE_ROY.place.model_copy(update={"latitude": 45.40, "longitude": -71.89})
        }
    )
    await upsert_leads(conn, run, [near])
    far = sighting("Plomberie Roy", source="osm", osm_id="node/3", lat=45.50, lng=-71.89)
    assert await upsert_leads(conn, run, [far]) == UpsertResult(new=1, merged=0)


async def test_two_osm_elements_are_two_places_even_at_one_phone(conn: Conn) -> None:
    run = await new_run(conn)
    leads = [
        sighting("Plomberie Roy", source="osm", osm_id="node/1"),
        sighting("Plomberie Roy Inc.", source="osm", osm_id="node/2"),
    ]
    assert await upsert_leads(conn, run, leads) == UpsertResult(new=2, merged=0)


DETAILS: dict[str, object] = {
    "thumbnail_url": "https://lh3.example.com/p/roy.jpg",
    "opening_hours": {"Monday": "8 AM-5 PM", "Sunday": "Closed"},
    "price_level": "$$",
    "description": "Plombier de quartier.",
}


async def test_place_details_are_stored_and_kept_when_a_later_sighting_lacks_them(
    conn: Conn,
) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="P1", cid="42", details=DETAILS)])
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="P1", cid="42")])

    (row,) = await run_leads(conn, run)
    assert (row.opening_hours, row.price_level, row.description) == (
        DETAILS["opening_hours"],
        "$$",
        "Plombier de quartier.",
    )
    assert row.has_photo
    assert row.maps_url == "https://www.google.com/maps?cid=42"
    assert "thumbnail_url" not in row.model_dump()


async def test_a_later_sighting_refreshes_the_details(conn: Conn) -> None:
    run = await new_run(conn)
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="P1", details=DETAILS)])
    newer = {**DETAILS, "opening_hours": {"Monday": "7 AM-3 PM"}}
    await upsert_leads(conn, run, [lead("Plomberie Roy", place_id="P1", details=newer)])

    (row,) = await run_leads(conn, run)
    assert row.opening_hours == {"Monday": "7 AM-3 PM"}
    assert row.maps_url is None
