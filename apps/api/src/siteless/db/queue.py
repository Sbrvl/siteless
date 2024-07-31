"""The run queue: each run row is a job, claimed with SKIP LOCKED and held by a lease (D2)."""

from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any
from uuid import UUID

from psycopg.rows import class_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from siteless.db.pool import Conn

MAX_ATTEMPTS = 3


class RunStatus(StrEnum):
    QUEUED = "queued"
    PLANNING = "planning"
    SEARCHING = "searching"
    ENRICHING = "enriching"
    DONE = "done"
    FAILED = "failed"
    CANCELLED = "cancelled"
    CAPPED = "capped"


TERMINAL = frozenset({RunStatus.DONE, RunStatus.FAILED, RunStatus.CANCELLED, RunStatus.CAPPED})


class Run(BaseModel):
    id: UUID
    plan_id: UUID | None = None
    niche: str
    region: str
    country: str
    status: RunStatus
    plan: dict[str, Any]
    estimate: dict[str, Any]
    cost: dict[str, Any] | None
    attempts: int
    worker_id: str | None
    lease_until: datetime | None
    cancel_requested: bool
    error: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class RunEvent(BaseModel):
    id: int
    run_id: UUID
    kind: str
    payload: dict[str, Any]
    created_at: datetime


ACTIVE_SQL = "('planning', 'searching', 'enriching')"

# Runs whose worker vanished: cancelled if asked, failed once out of attempts, each with the
# final status event a stream ends on. Rows another transaction holds are skipped, so
# claimants never queue behind each other here.
SWEEP_ABANDONED = f"""
WITH abandoned AS (
    SELECT id FROM runs
    WHERE status IN {ACTIVE_SQL} AND lease_until < now()
      AND (cancel_requested OR attempts >= %(max)s)
    FOR UPDATE SKIP LOCKED
),
swept AS (
    UPDATE runs SET
        status = CASE WHEN cancel_requested THEN 'cancelled' ELSE 'failed' END,
        error = CASE WHEN cancel_requested THEN error
                     ELSE 'gave up after ' || attempts || ' attempts: the worker stopped responding'
                END,
        finished_at = now(), lease_until = NULL
    FROM abandoned WHERE runs.id = abandoned.id
    RETURNING runs.id, runs.status, runs.error
)
INSERT INTO run_events (run_id, kind, payload)
SELECT id, 'status', jsonb_build_object('status', status, 'error', error) FROM swept
"""  # noqa: S608 (constant, no user input)

# The lease runs from the wall clock, not the transaction start, so waiting on locks costs none.
CLAIM = f"""
WITH next AS (
    SELECT id FROM runs
    WHERE NOT cancel_requested AND (
        status = 'queued'
        OR (status IN {ACTIVE_SQL} AND lease_until < now() AND attempts < %(max)s)
    )
    ORDER BY created_at, id
    LIMIT 1
    FOR UPDATE SKIP LOCKED
)
UPDATE runs SET
    status = 'planning', attempts = runs.attempts + 1, worker_id = %(worker)s,
    lease_until = clock_timestamp() + %(lease)s, started_at = coalesce(runs.started_at, now())
FROM next WHERE runs.id = next.id
RETURNING runs.*
"""  # noqa: S608 (constant, no user input)

# Every worker write is guarded by this: the run is still active and this worker holds it.
OWNED = f"id = %(run)s AND worker_id = %(worker)s AND status IN {ACTIVE_SQL}"


async def enqueue_run(
    conn: Conn,
    niche: str,
    region: str,
    country: str,
    plan: dict[str, Any],
    estimate: dict[str, Any],
    *,
    plan_id: UUID | None = None,
) -> UUID:
    async with conn.transaction():
        cursor = await conn.execute(
            """
            INSERT INTO runs (niche, region, country, plan, estimate, plan_id)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (niche, region, country, Jsonb(plan), Jsonb(estimate), plan_id),
        )
        row = await cursor.fetchone()
    assert row is not None
    run_id: UUID = row[0]
    return run_id


async def get_run(conn: Conn, run_id: UUID) -> Run | None:
    async with conn.cursor(row_factory=class_row(Run)) as cursor:
        await cursor.execute("SELECT * FROM runs WHERE id = %s", (run_id,))
        return await cursor.fetchone()


async def list_runs(conn: Conn, *, limit: int) -> list[Run]:
    async with conn.cursor(row_factory=class_row(Run)) as cursor:
        await cursor.execute("SELECT * FROM runs ORDER BY created_at DESC, id LIMIT %s", (limit,))
        return await cursor.fetchall()


async def set_status(conn: Conn, run_id: UUID, worker_id: str, status: RunStatus) -> bool:
    """Move a run this worker holds to another active stage; False when it lost the run."""
    if status in TERMINAL:
        msg = f"set_status takes an active status; use finish_run for {status}"
        raise ValueError(msg)
    cursor = await conn.execute(
        f"UPDATE runs SET status = %(status)s WHERE {OWNED}",  # noqa: S608 (constant)
        {"status": status, "run": run_id, "worker": worker_id},
    )
    return cursor.rowcount == 1


async def claim_next_run(conn: Conn, worker_id: str, lease_seconds: float) -> Run | None:
    """Claim the oldest queued run, or one whose lease expired, for `lease_seconds`."""
    lease = timedelta(seconds=lease_seconds)
    async with conn.transaction():
        await conn.execute(SWEEP_ABANDONED, {"max": MAX_ATTEMPTS})
        async with conn.cursor(row_factory=class_row(Run)) as cursor:
            await cursor.execute(CLAIM, {"max": MAX_ATTEMPTS, "worker": worker_id, "lease": lease})
            return await cursor.fetchone()


async def renew_lease(conn: Conn, run_id: UUID, worker_id: str, lease_seconds: float) -> bool:
    """Extend the lease; False means this worker no longer owns the run and must stop."""
    async with conn.transaction():
        cursor = await conn.execute(
            f"UPDATE runs SET lease_until = clock_timestamp() + %(lease)s WHERE {OWNED}",  # noqa: S608 (constant)
            {"lease": timedelta(seconds=lease_seconds), "run": run_id, "worker": worker_id},
        )
    return cursor.rowcount == 1


async def finish_run(
    conn: Conn,
    run_id: UUID,
    worker_id: str,
    status: RunStatus,
    error: str | None = None,
    cost: dict[str, Any] | None = None,
) -> bool:
    """End a run this worker holds; False means it lost the run and its outcome was discarded."""
    if status not in TERMINAL:
        msg = f"finish_run needs a terminal status ({', '.join(sorted(TERMINAL))}), got {status}"
        raise ValueError(msg)
    async with conn.transaction():
        cursor = await conn.execute(
            f"""
            UPDATE runs SET status = %(status)s, error = %(error)s, cost = coalesce(%(cost)s, cost),
                finished_at = now(), lease_until = NULL
            WHERE {OWNED}
            """,  # noqa: S608 (constant, no user input)
            {
                "status": status,
                "error": error,
                "cost": Jsonb(cost) if cost is not None else None,
                "run": run_id,
                "worker": worker_id,
            },
        )
    return cursor.rowcount == 1


async def request_cancel(conn: Conn, run_id: UUID) -> bool:
    """Cancel a queued run at once, or flag a running one for its worker; False if finished."""
    async with conn.transaction():
        cursor = await conn.execute(
            """
            UPDATE runs SET
                cancel_requested = true,
                status = CASE WHEN status = 'queued' THEN 'cancelled' ELSE status END,
                finished_at = CASE WHEN status = 'queued' THEN now() ELSE finished_at END
            WHERE id = %s AND status IN ('queued', 'planning', 'searching', 'enriching')
            RETURNING status
            """,
            (run_id,),
        )
        row = await cursor.fetchone()
        if row is not None and row[0] == RunStatus.CANCELLED:
            # No worker will write the final status event of a run that never started.
            await conn.execute(
                "INSERT INTO run_events (run_id, kind, payload) VALUES (%s, 'status', %s)",
                (run_id, Jsonb({"status": RunStatus.CANCELLED, "error": None})),
            )
    return row is not None


async def save_cost(conn: Conn, run_id: UUID, worker_id: str, cost: dict[str, Any]) -> bool:
    """Record the spend so far on a run this worker holds with a live lease; False if it lost it.

    Call it inside the transaction that stores the query's leads: the row lock it takes keeps
    the run from changing owner until they commit.
    """
    cursor = await conn.execute(
        f"""
        UPDATE runs SET cost = %(cost)s
        WHERE {OWNED} AND lease_until > clock_timestamp()
        """,  # noqa: S608 (constant, no user input)
        {"cost": Jsonb(cost), "run": run_id, "worker": worker_id},
    )
    return cursor.rowcount == 1


async def is_cancel_requested(conn: Conn, run_id: UUID) -> bool:
    cursor = await conn.execute("SELECT cancel_requested FROM runs WHERE id = %s", (run_id,))
    row = await cursor.fetchone()
    return bool(row and row[0])


async def append_event(
    conn: Conn, run_id: UUID, worker_id: str, kind: str, payload: dict[str, Any]
) -> int | None:
    """Add an event to a run this worker holds; None means it lost the run.

    Only the lease owner writes a run's events, and it holds the run row (FOR SHARE) until the
    insert commits, so a new owner cannot claim in between. One writer per run makes id order
    equal commit order, which SSE resumption by Last-Event-ID relies on.
    """
    async with conn.transaction():
        cursor = await conn.execute(
            f"SELECT 1 FROM runs WHERE {OWNED} FOR SHARE",  # noqa: S608 (constant)
            {"run": run_id, "worker": worker_id},
        )
        if await cursor.fetchone() is None:
            return None
        cursor = await conn.execute(
            "INSERT INTO run_events (run_id, kind, payload) VALUES (%s, %s, %s) RETURNING id",
            (run_id, kind, Jsonb(payload)),
        )
        row = await cursor.fetchone()
    assert row is not None
    event_id: int = row[0]
    return event_id


async def events_since(conn: Conn, run_id: UUID, after_id: int) -> list[RunEvent]:
    async with conn.cursor(row_factory=class_row(RunEvent)) as cursor:
        await cursor.execute(
            "SELECT * FROM run_events WHERE run_id = %s AND id > %s ORDER BY id",
            (run_id, after_id),
        )
        return await cursor.fetchall()
