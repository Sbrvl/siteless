"""One business seen by both place sources (decision D24).

The place already stored keeps its facts; a sighting from the other source only fills what is
missing. Web presence is combined and never downgraded: OpenStreetMap's "no website" means none
is tagged, so it cannot outweigh a site Google lists, while a site either source shows counts.
Google's rating and reviews win, since OpenStreetMap has none.
"""

from siteless.models import Place, Presence
from siteless.presence import classify_presence

_PRESENCE_RANK = {Presence.NONE: 0, Presence.SOCIAL_ONLY: 1, Presence.HAS_SITE: 2}


def merge_sighting(stored: Place, sighting: Place) -> Place:
    """The stored place with the gaps a sighting from the other source can fill."""
    google = stored if stored.source == "serper" else sighting
    return stored.model_copy(
        update={
            "place_id": stored.place_id or sighting.place_id,
            "cid": stored.cid or sighting.cid,
            "osm_id": stored.osm_id or sighting.osm_id,
            "name": stored.name or sighting.name,
            "address": stored.address or sighting.address,
            "latitude": stored.latitude if stored.latitude is not None else sighting.latitude,
            "longitude": stored.longitude if stored.longitude is not None else sighting.longitude,
            "phone": stored.phone or sighting.phone,
            "website": _stronger_website(stored.website, sighting.website),
            "types": stored.types or sighting.types,
            "rating": google.rating,
            "review_count": google.review_count,
            "source": "serper",
            "source_query": sighting.source_query,
        }
    )


def _stronger_website(stored: str | None, seen: str | None) -> str | None:
    # On a tie the stored link stays, so a merge never swaps one site for another.
    def rank(website: str | None) -> int:
        return _PRESENCE_RANK[classify_presence(website).label]

    return seen if rank(seen) > rank(stored) else stored
