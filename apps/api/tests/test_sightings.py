from siteless.models import Place, SearchQuery
from siteless.sightings import merge_sighting

QUERY = SearchQuery(term="plombier", city="Sherbrooke", region="QC", country="CA")
GOOGLE = Place(
    place_id="ChIJsynthetic1",
    name="Plomberie Roy",
    address="123 rue Principale",
    phone="+18195550101",
    website="https://www.facebook.com/plomberieroy",
    rating=4.6,
    review_count=31,
    source_query=QUERY,
)
OSM = Place(
    place_id=None,
    osm_id="node/1",
    name="Plomberie Roy Inc.",
    address="",
    latitude=45.4,
    longitude=-71.89,
    website=None,
    types=("plumber",),
    source="osm",
    source_query=QUERY,
)


def test_osm_fills_gaps_and_never_downgrades_presence() -> None:
    merged = merge_sighting(GOOGLE, OSM)
    assert (merged.name, merged.address, merged.website) == (
        "Plomberie Roy",
        "123 rue Principale",
        "https://www.facebook.com/plomberieroy",
    )
    assert (merged.latitude, merged.types, merged.osm_id, merged.place_id) == (
        45.4,
        ("plumber",),
        "node/1",
        "ChIJsynthetic1",
    )
    assert (merged.rating, merged.review_count, merged.source) == (4.6, 31, "serper")


def test_a_site_from_either_source_wins_over_a_social_page() -> None:
    owned = OSM.model_copy(update={"website": "https://plomberieroy.example"})
    assert merge_sighting(GOOGLE, owned).website == "https://plomberieroy.example"


def test_google_reviews_win_when_google_is_the_sighting() -> None:
    merged = merge_sighting(OSM, GOOGLE)
    assert (merged.rating, merged.review_count, merged.name) == (4.6, 31, "Plomberie Roy Inc.")
    assert (merged.place_id, merged.osm_id) == ("ChIJsynthetic1", "node/1")
