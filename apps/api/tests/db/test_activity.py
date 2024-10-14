"""Status, note and follow-up changes, and the activity rows they write in the same transaction."""

from datetime import date

import pytest
from factories import make_lead, seed

from siteless.db import activity
from siteless.db.activity import CallDetail, CallOutcome, NoteDetail, StatusDetail
from siteless.db.leads import PlaceChanges, update_places
from siteless.db.pool import Conn
from siteless.models import PlaceStatus


async def kinds(conn: Conn, place_id: int) -> list[str]:
    page = await activity.place_activity(conn, place_id)
    return [entry.kind for entry in page.items]


async def test_a_status_change_is_logged_with_the_previous_status(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    [updated] = await update_places(conn, [place], PlaceChanges(status=PlaceStatus.CONTACTED))
    assert updated.status is PlaceStatus.CONTACTED
    [entry] = (await activity.place_activity(conn, place)).items
    assert entry.kind == "status"
    assert entry.detail == StatusDetail(previous=PlaceStatus.NEW, status=PlaceStatus.CONTACTED)


async def test_unchanged_values_write_no_activity(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    await update_places(conn, [place], PlaceChanges(status=PlaceStatus.NEW, note=""))
    assert await kinds(conn, place) == []


async def test_note_and_follow_up_changes_are_logged_together(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    changes = PlaceChanges(note="Rappeler lundi", follow_up_at=date(2026, 12, 21))
    [updated] = await update_places(conn, [place], changes)
    assert (updated.note, updated.follow_up_at) == ("Rappeler lundi", date(2026, 12, 21))
    assert sorted(await kinds(conn, place)) == ["follow_up", "note"]
    entries = {entry.kind: entry for entry in (await activity.place_activity(conn, place)).items}
    assert entries["note"].detail == NoteDetail(note="Rappeler lundi")


async def test_an_explicit_null_clears_the_follow_up_and_an_absent_one_keeps_it(
    conn: Conn,
) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    await update_places(conn, [place], PlaceChanges(follow_up_at=date(2026, 12, 21)))
    [kept] = await update_places(conn, [place], PlaceChanges(note="Pas de réponse"))
    assert kept.follow_up_at == date(2026, 12, 21)
    [cleared] = await update_places(conn, [place], PlaceChanges(follow_up_at=None))
    assert cleared.follow_up_at is None
    newest = (await activity.place_activity(conn, place)).items[0]
    assert newest.kind == "follow_up"
    assert newest.model_dump()["detail"] == {"previous": date(2026, 12, 21), "follow_up_at": None}


async def test_bulk_changes_log_one_row_per_place_and_ignore_unknown_ids(conn: Conn) -> None:
    first, second = await seed(conn, make_lead("Plomberie Une"), make_lead("Plomberie Deux"))
    updated = await update_places(
        conn, [second, 999_999, first], PlaceChanges(status=PlaceStatus.LOST)
    )
    assert [row.id for row in updated] == sorted([first, second])
    assert await kinds(conn, first) == await kinds(conn, second) == ["status"]


async def test_a_failed_activity_write_rolls_the_change_back(
    conn: Conn, monkeypatch: pytest.MonkeyPatch
) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))

    async def broken(*_: object) -> None:
        raise RuntimeError("disk full")

    monkeypatch.setattr(activity, "record", broken)
    with pytest.raises(RuntimeError, match="disk full"):
        await update_places(conn, [place], PlaceChanges(status=PlaceStatus.WON))
    cursor = await conn.execute("SELECT status FROM places WHERE id = %s", (place,))
    assert await cursor.fetchone() == ("new",)


async def test_calls_are_logged_and_pages_run_newest_first(conn: Conn) -> None:
    [place] = await seed(conn, make_lead("Plomberie Fictive"))
    for outcome in (CallOutcome.NO_ANSWER, CallOutcome.VOICEMAIL, CallOutcome.TALKED):
        await activity.log_call(conn, place, CallDetail(outcome=outcome, note=outcome.value))
    first = await activity.place_activity(conn, place, limit=2)
    assert [entry.detail.note for entry in first.items] == ["talked", "voicemail"]  # type: ignore[union-attr]
    assert first.next_cursor is not None
    rest = await activity.place_activity(conn, place, cursor=first.next_cursor, limit=2)
    assert [entry.detail.note for entry in rest.items] == ["no_answer"]  # type: ignore[union-attr]
    assert rest.next_cursor is None


async def test_a_call_for_an_unknown_place_is_none(conn: Conn) -> None:
    assert await activity.log_call(conn, 999_999, CallDetail(outcome=CallOutcome.TALKED)) is None
