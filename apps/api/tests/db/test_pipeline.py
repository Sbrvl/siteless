"""The pipeline board, its filters and cursors, follow-ups due, and the rows behind exports."""

from datetime import date

import pytest
from factories import make_lead, seed

from siteless.db import lists, pipeline
from siteless.db.leads import PlaceChanges, PlaceRow, update_places
from siteless.db.pipeline import InvalidCursorError, PipelineFilters
from siteless.db.pool import Conn
from siteless.models import PlaceStatus, Presence

TODAY = date(2026, 12, 21)
EVERYTHING = PipelineFilters(crm=False)


def names(places: list[PlaceRow]) -> list[str]:
    return [place.name for place in places]


async def move(conn: Conn, ids: list[int], **changes: object) -> None:
    await update_places(conn, ids, PlaceChanges.model_validate(changes))


async def test_the_board_has_every_status_in_order_with_counts(conn: Conn) -> None:
    first, second, _ = await seed(
        conn, make_lead("Plomberie Une"), make_lead("Plomberie Deux"), make_lead("Plomberie Trois")
    )
    await move(conn, [first], status="meeting")
    await move(conn, [second], status="lost")
    board = await pipeline.board(conn, EVERYTHING)
    assert [column.status for column in board.columns] == list(PlaceStatus)
    counts = {column.status: column.count for column in board.columns}
    assert counts == {"new": 1, "contacted": 0, "meeting": 1, "won": 0, "lost": 1}
    assert names(board.columns[2].cards) == ["Plomberie Une"]


async def test_cards_put_the_soonest_follow_up_first_then_the_best_score(conn: Conn) -> None:
    *_, later, soon = await seed(
        conn,
        make_lead("Low", score=40),
        make_lead("High", score=90),
        make_lead("Later", score=10),
        make_lead("Soon", score=20),
    )
    await move(conn, [later], follow_up_at=date(2026, 12, 30))
    await move(conn, [soon], follow_up_at=TODAY)
    [new] = (await pipeline.board(conn, EVERYTHING)).columns[:1]
    assert names(new.cards) == ["Soon", "Later", "High", "Low"]


async def test_a_column_pages_with_its_cursor_without_gaps_or_repeats(conn: Conn) -> None:
    leads = [make_lead(f"Plomberie {n:02}", score=50 + n % 3) for n in range(7)]
    ids = await seed(conn, *leads)
    await move(conn, ids[:2], follow_up_at=TODAY)
    seen: list[str] = []
    page = await pipeline.column(conn, PlaceStatus.NEW, EVERYTHING, limit=3)
    seen += names(page.cards)
    while page.next_cursor:
        page = await pipeline.column(
            conn, PlaceStatus.NEW, EVERYTHING, cursor=page.next_cursor, limit=3
        )
        seen += names(page.cards)
    assert sorted(seen) == sorted(lead.place.name for lead in leads)
    assert len(seen) == len(set(seen))
    assert page.count == 7


@pytest.mark.parametrize("cursor", ["nope", "WzEsMl0=", "WyJ4IiwgMSwgMl0="])
async def test_a_cursor_it_did_not_make_is_refused(conn: Conn, cursor: str) -> None:
    with pytest.raises(InvalidCursorError):
        await pipeline.column(conn, PlaceStatus.NEW, EVERYTHING, cursor=cursor)


async def test_leads_by_default_any_presence_on_request(conn: Conn) -> None:
    await seed(
        conn,
        make_lead("No Site"),
        make_lead("Social", presence=Presence.SOCIAL_ONLY),
        make_lead("Has Site", presence=Presence.HAS_SITE),
    )

    async def new_cards(filters: PipelineFilters) -> list[str]:
        return sorted(names((await pipeline.board(conn, filters)).columns[0].cards))

    assert await new_cards(EVERYTHING) == ["No Site", "Social"]
    assert await new_cards(PipelineFilters(crm=False, presence="any")) == [
        "Has Site",
        "No Site",
        "Social",
    ]
    assert await new_cards(PipelineFilters(crm=False, presence=Presence.SOCIAL_ONLY)) == ["Social"]


async def test_filters_by_list_and_by_text(conn: Conn) -> None:
    laval, montreal = await seed(
        conn, make_lead("Plomberie Roy"), make_lead("Toiture Lune", city="Montréal")
    )
    to_call = await lists.create_list(conn, "To call")
    await lists.add_places(conn, to_call.id, [montreal])
    on_list = await pipeline.board(conn, PipelineFilters(crm=False, list_id=to_call.id))
    assert names(on_list.columns[0].cards) == ["Toiture Lune"]
    by_city = await pipeline.board(conn, PipelineFilters(crm=False, q="  MONTRÉAL "))
    assert names(by_city.columns[0].cards) == ["Toiture Lune"]
    by_name = await pipeline.board(conn, PipelineFilters(crm=False, q="roy"))
    assert [c.id for c in by_name.columns[0].cards] == [laval]
    assert (await pipeline.board(conn, PipelineFilters(crm=False, q="100%_"))).columns[0].count == 0


async def test_matching_places_export_every_status_in_board_order(conn: Conn) -> None:
    won, new, contacted = await seed(
        conn, make_lead("Won"), make_lead("New"), make_lead("Contacted")
    )
    await move(conn, [won], status="won")
    await move(conn, [contacted], status="contacted")
    assert names(await pipeline.matching_places(conn, EVERYTHING)) == ["New", "Contacted", "Won"]
    only_won = await pipeline.matching_places(conn, EVERYTHING, PlaceStatus.WON)
    assert [place.id for place in only_won] == [won]
    assert new not in [place.id for place in only_won]


@pytest.mark.parametrize(
    ("due", "expected"),
    [
        ("today", ["Today"]),
        ("overdue", ["Last week", "Yesterday"]),
        ("week", ["Today", "In six days"]),
    ],
)
async def test_follow_ups_by_window_leave_out_closed_places(
    conn: Conn, due: pipeline.Due, expected: list[str]
) -> None:
    dates = {
        "Last week": date(2026, 12, 14),
        "Yesterday": date(2026, 12, 20),
        "Today": TODAY,
        "In six days": date(2026, 12, 27),
        "In a week": date(2026, 12, 28),
        "Won today": TODAY,
        "Lost yesterday": date(2026, 12, 20),
    }
    ids = await seed(conn, *(make_lead(name) for name in dates))
    for place_id, follow_up in zip(ids, dates.values(), strict=True):
        await move(conn, [place_id], follow_up_at=follow_up)
    await move(conn, [ids[5]], status="won")
    await move(conn, [ids[6]], status="lost")
    found = await pipeline.follow_ups(conn, due, TODAY)
    assert (names(found.places), found.count, found.today) == (expected, len(expected), TODAY)


async def test_follow_ups_count_past_the_limit(conn: Conn) -> None:
    ids = await seed(conn, *(make_lead(f"Plomberie {n}") for n in range(3)))
    await move(conn, ids, follow_up_at=TODAY)
    found = await pipeline.follow_ups(conn, "today", TODAY, limit=2)
    assert (len(found.places), found.count) == (2, 3)
