"""Saved lists of places ("Laval plumbers to call"), with every membership change logged (D20)."""

from collections.abc import Sequence
from datetime import datetime
from typing import Annotated, Literal

import psycopg
from psycopg.rows import TupleRow, class_row
from pydantic import BaseModel, Field, StringConstraints

from siteless.db import activity
from siteless.db.activity import ListDetail
from siteless.db.pool import Conn

MAX_NAME = 80

ListName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_NAME)
]


class PlaceList(BaseModel):
    id: int
    name: str
    place_count: int = Field(description="Places on the list")
    created_at: datetime
    updated_at: datetime


class MembershipChange(BaseModel):
    changed: list[int] = Field(
        description="Ids actually added or removed; ids already in (or not in) the list are omitted"
    )
    list: PlaceList


class ListNameTakenError(ValueError):
    def __init__(self, name: str) -> None:
        super().__init__(f'A list named "{name}" already exists; pick another name')


class UnknownPlacesError(LookupError):
    def __init__(self, ids: Sequence[int]) -> None:
        self.ids = sorted(ids)
        super().__init__(f"No place with id {', '.join(map(str, self.ids))}")


SELECT_LISTS = """
SELECT l.id, l.name, l.created_at, l.updated_at,
       (SELECT count(*) FROM list_places lp WHERE lp.list_id = l.id) AS place_count
FROM lists l
"""


async def all_lists(conn: Conn) -> list[PlaceList]:
    async with conn.cursor(row_factory=class_row(PlaceList)) as cursor:
        await cursor.execute(SELECT_LISTS + " ORDER BY lower(l.name), l.id")
        return await cursor.fetchall()


async def get_list(conn: Conn, list_id: int) -> PlaceList | None:
    async with conn.cursor(row_factory=class_row(PlaceList)) as cursor:
        await cursor.execute(SELECT_LISTS + " WHERE l.id = %s", (list_id,))
        return await cursor.fetchone()


async def find_list(conn: Conn, name: str) -> PlaceList | None:
    """The list with this name, compared case-insensitively."""
    async with conn.cursor(row_factory=class_row(PlaceList)) as cursor:
        await cursor.execute(SELECT_LISTS + " WHERE lower(l.name) = lower(%s)", (name.strip(),))
        return await cursor.fetchone()


async def create_list(conn: Conn, name: str) -> PlaceList:
    """Raises ListNameTakenError when a list already has this name in any case."""
    cursor = await _unique_name(
        conn, name, "INSERT INTO lists (name) VALUES (%s) RETURNING id", (name,)
    )
    row = await cursor.fetchone()
    assert row is not None
    created = await get_list(conn, row[0])
    assert created is not None
    return created


async def rename_list(conn: Conn, list_id: int, name: str) -> PlaceList | None:
    """None when there is no such list; raises ListNameTakenError on a clash with another."""
    await _unique_name(
        conn, name, "UPDATE lists SET name = %s, updated_at = now() WHERE id = %s", (name, list_id)
    )
    return await get_list(conn, list_id)


async def delete_list(conn: Conn, list_id: int) -> bool:
    """Delete a list (not its places); each member's activity records that it left the list."""
    async with conn.transaction():
        cursor = await conn.execute("SELECT name FROM lists WHERE id = %s FOR UPDATE", (list_id,))
        row = await cursor.fetchone()
        if row is None:
            return False
        members = await conn.execute(
            "SELECT place_id FROM list_places WHERE list_id = %s ORDER BY place_id", (list_id,)
        )
        removed = [place_id for (place_id,) in await members.fetchall()]
        await _log(conn, list_id, row[0], "removed", removed)
        await conn.execute("DELETE FROM lists WHERE id = %s", (list_id,))
    return True


async def add_places(conn: Conn, list_id: int, place_ids: Sequence[int]) -> MembershipChange | None:
    """Add places to a list; None for an unknown list, UnknownPlacesError for unknown places."""
    query = """
        INSERT INTO list_places (list_id, place_id) SELECT %s, unnest(%s::bigint[])
        ON CONFLICT DO NOTHING RETURNING place_id
    """
    return await _change(conn, list_id, place_ids, "added", query)


async def remove_places(
    conn: Conn, list_id: int, place_ids: Sequence[int]
) -> MembershipChange | None:
    """Remove places from a list; same errors as add_places."""
    query = """
        DELETE FROM list_places WHERE list_id = %s AND place_id = ANY(%s) RETURNING place_id
    """
    return await _change(conn, list_id, place_ids, "removed", query)


async def add_to_named_list(
    conn: Conn, name: str, place_ids: Sequence[int]
) -> tuple[MembershipChange, bool]:
    """Find or make the list called `name` and add the places, all or nothing.

    Returns the change and whether the list was made. A list made by a concurrent call between
    the lookup and the insert is used rather than reported as a clash.
    """
    async with conn.transaction():
        saved = await find_list(conn, name)
        created = saved is None
        if saved is None:
            try:
                async with conn.transaction():
                    saved = await create_list(conn, name)
            except ListNameTakenError:
                saved = await find_list(conn, name)
                created = False
                if saved is None:  # made and deleted again by others in that instant
                    raise
        change = await add_places(conn, saved.id, place_ids)
        assert change is not None, "the list is locked by this transaction"
    return change, created


async def _change(
    conn: Conn,
    list_id: int,
    place_ids: Sequence[int],
    action: Literal["added", "removed"],
    query: str,
) -> MembershipChange | None:
    async with conn.transaction():
        cursor = await conn.execute("SELECT name FROM lists WHERE id = %s FOR UPDATE", (list_id,))
        row = await cursor.fetchone()
        if row is None:
            return None
        await _require_places(conn, place_ids)
        changed_rows = await conn.execute(query, (list_id, list(place_ids)))
        changed = sorted(place_id for (place_id,) in await changed_rows.fetchall())
        if changed:
            await conn.execute("UPDATE lists SET updated_at = now() WHERE id = %s", (list_id,))
        await _log(conn, list_id, row[0], action, changed)
    place_list = await get_list(conn, list_id)
    assert place_list is not None
    return MembershipChange(list=place_list, changed=changed)


async def _require_places(conn: Conn, place_ids: Sequence[int]) -> None:
    cursor = await conn.execute("SELECT id FROM places WHERE id = ANY(%s)", (list(place_ids),))
    known = {place_id for (place_id,) in await cursor.fetchall()}
    if unknown := set(place_ids) - known:
        raise UnknownPlacesError(list(unknown))


async def _log(
    conn: Conn,
    list_id: int,
    name: str,
    action: Literal["added", "removed"],
    place_ids: Sequence[int],
) -> None:
    detail = ListDetail(action=action, list_id=list_id, list_name=name)
    await activity.record(conn, [(place_id, detail) for place_id in place_ids])


async def _unique_name(
    conn: Conn, name: str, query: str, params: tuple[object, ...]
) -> psycopg.AsyncCursor[TupleRow]:
    try:
        return await conn.execute(query, params)
    except psycopg.errors.UniqueViolation as exc:
        raise ListNameTakenError(name) from exc
