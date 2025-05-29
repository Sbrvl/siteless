import asyncio
from datetime import timedelta
from uuid import UUID

import pytest
from psycopg import AsyncConnection

from siteless.db.pool import Conn
from siteless.db.queue import (
    CLAIM,
    MAX_ATTEMPTS,
    RunStatus,
    append_event,
    claim_next_run,
    enqueue_run,
    events_since,
    finish_run,
    get_run,
    is_cancel_requested,
    renew_lease,
    request_cancel,
    save_cost,
)


async def expire_lease(conn: Conn, run_id: UUID) -> None:
    await conn.execute(
        "UPDATE runs SET lease_until = now() - interval '1 second' WHERE id = %s", (run_id,)
    )


async def test_enqueue_then_claim(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "plombier", "QC", "CA", {"terms": ["plombier"]}, {"usd": 0.1})
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    assert run.id == run_id
    assert run.status is RunStatus.PLANNING
    assert run.plan == {"terms": ["plombier"]}
    assert run.attempts == 1
    assert run.worker_id == "w1"
    assert run.started_at is not None
    assert await claim_next_run(conn, "w2", 60) is None


async def test_claims_oldest_first(conn: Conn) -> None:
    first = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await enqueue_run(conn, "b", "QC", "CA", {}, {})
    run = await claim_next_run(conn, "w1", 60)
    assert run is not None
    assert run.id == first


async def test_concurrent_claimers_never_share_a_run(conn: Conn, conninfo: str) -> None:
    for niche in ("a", "b", "c"):
        await enqueue_run(conn, niche, "QC", "CA", {}, {})
    async with (
        await AsyncConnection.connect(conninfo, autocommit=True) as one,
        await AsyncConnection.connect(conninfo, autocommit=True) as two,
    ):
        for _ in range(2):
            got = await asyncio.gather(claim_next_run(one, "w1", 60), claim_next_run(two, "w2", 60))
            ids = [run.id for run in got if run is not None]
            assert len(ids) == len(set(ids))
    cursor = await conn.execute("SELECT count(*), sum(attempts) FROM runs")
    assert await cursor.fetchone() == (3, 3)


async def test_expired_lease_is_reclaimed(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    assert await claim_next_run(conn, "w2", 60) is None
    await expire_lease(conn, run_id)
    run = await claim_next_run(conn, "w2", 60)
    assert run is not None
    assert (run.id, run.worker_id, run.attempts) == (run_id, "w2", 2)


async def test_exhausted_attempts_fail_the_run(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    for _ in range(MAX_ATTEMPTS):
        assert await claim_next_run(conn, "w1", 60) is not None
        await expire_lease(conn, run_id)
    assert await claim_next_run(conn, "w1", 60) is None
    run = await get_run(conn, run_id)
    assert run is not None
    assert run.status is RunStatus.FAILED
    assert run.error is not None
    assert "3 attempts" in run.error
    events = await events_since(conn, run_id, 0)
    assert [(e.kind, e.payload) for e in events] == [
        ("status", {"status": "failed", "error": run.error})
    ]


async def test_sweeping_a_cancelled_run_writes_its_final_event(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    await request_cancel(conn, run_id)
    await expire_lease(conn, run_id)
    assert await claim_next_run(conn, "w2", 60) is None
    events = await events_since(conn, run_id, 0)
    assert [e.payload for e in events] == [{"status": "cancelled", "error": None}]


async def test_renew_lease_only_for_owner(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    assert await renew_lease(conn, run_id, "w1", 60) is True
    assert await renew_lease(conn, run_id, "w2", 60) is False


async def test_finish_run_records_outcome(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    assert await finish_run(conn, run_id, "w1", RunStatus.DONE, cost={"credits": 12}) is True
    run = await get_run(conn, run_id)
    assert run is not None
    assert (run.status, run.cost, run.lease_until) == (RunStatus.DONE, {"credits": 12}, None)
    assert run.finished_at is not None
    assert await renew_lease(conn, run_id, "w1", 60) is False


async def test_finish_run_rejects_non_terminal_status(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    with pytest.raises(ValueError, match="terminal"):
        await finish_run(conn, run_id, "w1", RunStatus.SEARCHING)


async def test_cancel_queued_run_is_immediate(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await request_cancel(conn, run_id)
    run = await get_run(conn, run_id)
    assert run is not None
    assert run.status is RunStatus.CANCELLED
    assert await claim_next_run(conn, "w1", 60) is None
    events = await events_since(conn, run_id, 0)
    assert [(e.kind, e.payload) for e in events] == [
        ("status", {"status": "cancelled", "error": None})
    ]


async def test_cancel_running_run_sets_flag(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    assert await is_cancel_requested(conn, run_id) is False
    assert await request_cancel(conn, run_id)
    assert await is_cancel_requested(conn, run_id) is True
    assert await events_since(conn, run_id, 0) == [], "its worker writes the final event"


async def test_events_are_ordered_and_resumable(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    ids = []
    for n in range(3):
        event_id = await append_event(conn, run_id, "w1", "progress", {"n": n})
        assert event_id is not None
        ids.append(event_id)
    assert ids == sorted(ids)
    everything = await events_since(conn, run_id, 0)
    assert [event.payload for event in everything] == [{"n": 0}, {"n": 1}, {"n": 2}]
    rest = await events_since(conn, run_id, ids[0])
    assert [event.id for event in rest] == ids[1:]
    assert all(event.kind == "progress" for event in rest)


async def reclaimed_by_w2(conn: Conn) -> UUID:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    await expire_lease(conn, run_id)
    assert await claim_next_run(conn, "w2", 60) is not None
    return run_id


async def test_stale_worker_cannot_finish_a_reclaimed_run(conn: Conn) -> None:
    run_id = await reclaimed_by_w2(conn)
    assert await finish_run(conn, run_id, "w1", RunStatus.DONE) is False
    run = await get_run(conn, run_id)
    assert run is not None
    assert (run.status, run.worker_id) == (RunStatus.PLANNING, "w2")
    assert run.lease_until is not None


async def test_finish_run_never_overwrites_a_terminal_status(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await request_cancel(conn, run_id)
    assert await finish_run(conn, run_id, "w1", RunStatus.DONE) is False
    run = await get_run(conn, run_id)
    assert run is not None
    assert run.status is RunStatus.CANCELLED


async def test_finish_run_twice_is_a_no_op(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    assert await finish_run(conn, run_id, "w1", RunStatus.CANCELLED) is True
    assert await finish_run(conn, run_id, "w1", RunStatus.DONE) is False
    run = await get_run(conn, run_id)
    assert run is not None
    assert run.status is RunStatus.CANCELLED


async def test_only_the_lease_owner_appends_events(conn: Conn) -> None:
    run_id = await reclaimed_by_w2(conn)
    assert await append_event(conn, run_id, "w1", "progress", {}) is None
    assert await append_event(conn, run_id, "w2", "progress", {}) is not None
    assert [event.kind for event in await events_since(conn, run_id, 0)] == ["progress"]


async def test_claim_skips_expired_run_flagged_for_cancel(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    await request_cancel(conn, run_id)
    await expire_lease(conn, run_id)
    # The claim alone, as if the cancel landed after the sweep in the same transaction.
    cursor = await conn.execute(
        CLAIM, {"max": MAX_ATTEMPTS, "worker": "w2", "lease": timedelta(seconds=60)}
    )
    assert await cursor.fetchone() is None


async def test_save_cost_needs_the_run_and_a_live_lease(conn: Conn) -> None:
    run_id = await enqueue_run(conn, "a", "QC", "CA", {}, {})
    await claim_next_run(conn, "w1", 60)
    assert await save_cost(conn, run_id, "w1", {"credits": 3}) is True
    assert await save_cost(conn, run_id, "w2", {"credits": 9}) is False
    await expire_lease(conn, run_id)
    assert await save_cost(conn, run_id, "w1", {"credits": 9}) is False
    run = await get_run(conn, run_id)
    assert run is not None
    assert run.cost == {"credits": 3}
