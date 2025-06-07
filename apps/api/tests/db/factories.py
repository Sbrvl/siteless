"""Synthetic places stored the way a run stores them, for the pipeline, lists and activity tests."""

from siteless.db.pool import Conn
from siteless.db.queue import enqueue_run
from siteless.db.repo import upsert_leads
from siteless.models import (
    Lead,
    LeadScore,
    PhoneInfo,
    Place,
    Presence,
    PresenceVerdict,
    SearchQuery,
)


def make_lead(
    name: str,
    *,
    presence: Presence = Presence.NONE,
    score: int = 70,
    city: str = "Laval",
    phone: str | None = None,
) -> Lead:
    query = SearchQuery(term="plombier", city=city, region="QC", country="CA", language="fr")
    place = Place(
        place_id=f"synthetic-{name}",
        name=name,
        address=f"{len(name)} rue Fictive, {city}, QC",
        latitude=45.5,
        longitude=-73.7,
        phone=phone,
        rating=4.5,
        review_count=12,
        source_query=query,
    )
    return Lead(
        place=place,
        website="https://example.com" if presence is Presence.HAS_SITE else None,
        presence=PresenceVerdict(label=presence, signals=("Synthetic signal",)),
        phone=PhoneInfo(e164=phone, valid=phone is not None),
        category="plumber",
        score=LeadScore(score=score, reasons=("Synthetic reason",)),
    )


async def seed(conn: Conn, *leads: Lead) -> list[int]:
    """Store the leads from one run; returns their place ids in the order given."""
    run_id = await enqueue_run(conn, "plombier", "Laval", "CA", {}, {})
    await upsert_leads(conn, run_id, leads)
    ids = []
    for lead in leads:
        cursor = await conn.execute(
            "SELECT id FROM places WHERE place_id = %s", (lead.place.place_id,)
        )
        row = await cursor.fetchone()
        assert row is not None
        ids.append(int(row[0]))
    return ids
