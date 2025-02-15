"""Saved lists: unique names in any case, membership changes, and their activity rows."""

import asyncio

import pytest
from factories import make_lead, seed
from psycopg_pool import AsyncConnectionPool

from siteless.db import activity, lists
from siteless.db.activity import ListDetail
from siteless.db.lists import ListNameTakenError, UnknownPlacesError
from siteless.db.pool import Conn


async def test_names_are_unique_in_any_case(conn: Conn) -> None:
    created = await lists.create_list(conn, "Laval plumbers")
    assert (created.name, created.place_count) == ("Laval plumbers", 0)
    with pytest.raises(ListNameTakenError, match='"LAVAL PLUMBERS" already exists'):
        await lists.create_list(conn, "LAVAL PLUMBERS")
    other = await lists.create_list(conn, "Won 2026")
    with pytest.raises(ListNameTakenError):
        await lists.rename_list(conn, other.id, "laval plumbers")
    assert await lists.find_list(conn, " laval PLUMBERS ") == created


async def test_rename_keeps_the_members_and_a_case_only_rename_is_allowed(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    created = await lists.create_list(conn, "laval plumbers")
    await lists.add_places(conn, created.id, [place])
    renamed = await lists.rename_list(conn, created.id, "Laval Plumbers")
    assert renamed is not None
    assert (renamed.name, renamed.place_count) == ("Laval Plumbers", 1)
    assert renamed.updated_at >= created.updated_at
    assert await lists.rename_list(conn, 999_999, "Nothing") is None


async def test_add_and_remove_report_only_what_changed(conn: Conn) -> None:
    first, second = await seed(conn, make_lead("Plomberie Une"), make_lead("Plomberie Deux"))
    created = await lists.create_list(conn, "To call")
    added = await lists.add_places(conn, created.id, [first, second])
    assert added is not None
    assert (added.changed, added.list.place_count) == (sorted([first, second]), 2)
    again = await lists.add_places(conn, created.id, [first])
    assert again is not None
    assert again.changed == []
    removed = await lists.remove_places(conn, created.id, [second])
    assert removed is not None
    assert (removed.changed, removed.list.place_count) == ([second], 1)


async def test_membership_changes_are_logged_on_each_place(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    created = await lists.create_list(conn, "To call")
    await lists.add_places(conn, created.id, [place])
    await lists.add_places(conn, created.id, [place])
    await lists.remove_places(conn, created.id, [place])
    details = [entry.detail for entry in (await activity.place_activity(conn, place)).items]
    assert details == [
        ListDetail(action="removed", list_id=created.id, list_name="To call"),
        ListDetail(action="added", list_id=created.id, list_name="To call"),
    ]


async def test_unknown_places_are_named_and_nothing_changes(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    created = await lists.create_list(conn, "To call")
    with pytest.raises(UnknownPlacesError, match="No place with id 999998, 999999") as caught:
        await lists.add_places(conn, created.id, [place, 999_999, 999_998])
    assert caught.value.ids == [999_998, 999_999]
    assert (await lists.get_list(conn, created.id)) == created


async def test_an_unknown_list_is_none(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    assert await lists.add_places(conn, 999_999, [place]) is None
    assert await lists.remove_places(conn, 999_999, [place]) is None
    assert await lists.delete_list(conn, 999_999) is False


async def test_deleting_a_list_keeps_its_places_and_logs_their_removal(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    created = await lists.create_list(conn, "To call")
    await lists.add_places(conn, created.id, [place])
    assert await lists.delete_list(conn, created.id) is True
    assert await lists.all_lists(conn) == []
    newest = (await activity.place_activity(conn, place)).items[0]
    assert newest.detail == ListDetail(action="removed", list_id=created.id, list_name="To call")


async def test_lists_are_sorted_by_name_ignoring_case(conn: Conn) -> None:
    for name in ("won 2026", "Laval", "b-list"):
        await lists.create_list(conn, name)
    assert [found.name for found in await lists.all_lists(conn)] == ["b-list", "Laval", "won 2026"]


async def test_add_to_named_list_makes_nothing_when_a_place_is_unknown(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    with pytest.raises(UnknownPlacesError):
        await lists.add_to_named_list(conn, "To call", [place, 999_999])
    assert await lists.all_lists(conn) == []


async def test_concurrent_adds_to_a_new_name_share_one_list(
    conn: Conn, pool: AsyncConnectionPool[Conn]
) -> None:
    ids = await seed(conn, *(make_lead(f"Plomberie {n}") for n in range(4)))

    async def add(place_id: int) -> bool:
        async with pool.connection() as own:
            _, created = await lists.add_to_named_list(own, "To call", [place_id])
            return created

    created = await asyncio.gather(*(add(place_id) for place_id in ids))
    assert sorted(created) == [False, False, False, True]
    [saved] = await lists.all_lists(conn)
    assert (saved.name, saved.place_count) == ("To call", 4)
