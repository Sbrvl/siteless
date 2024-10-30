"""The worker process: claim one run at a time from the Postgres queue and execute it."""

import asyncio
import signal
import socket
import uuid
from contextlib import suppress

import structlog

from siteless.db.migrate import apply_migrations
from siteless.db.pool import create_pool
from siteless.db.queue import Run, claim_next_run, renew_lease
from siteless.runner import RunDeps, execute_run, place_source
from siteless.settings import Settings

POLL_SECONDS = 1.0
RENEW_SECONDS = 20.0
log = structlog.get_logger(__name__)


def new_worker_id() -> str:
    return f"{socket.gethostname()}-{uuid.uuid4().hex[:8]}"


async def serve(settings: Settings) -> None:
    """Work until SIGTERM or SIGINT; the run in progress is finished before exiting."""
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, stop.set)
    await run_worker(settings, stop=stop)


async def run_worker(
    settings: Settings, *, stop: asyncio.Event, poll_seconds: float = POLL_SECONDS
) -> None:
    async with create_pool(settings.database_url) as pool:
        async with pool.connection() as conn:
            await apply_migrations(conn)
        async with place_source(settings, pool) as source:
            deps = RunDeps(
                pool=pool,
                source=source,
                settings=settings,
                worker_id=new_worker_id(),
                paid=settings.paid_search,
            )
            log.info(
                "worker.started",
                worker_id=deps.worker_id,
                demo=settings.demo_mode,
                source=source.name,
            )
            await work_until(deps, stop=stop, poll_seconds=poll_seconds)
    log.info("worker.stopped", worker_id=deps.worker_id)


async def work_until(deps: RunDeps, *, stop: asyncio.Event, poll_seconds: float) -> None:
    """Work runs until `stop` is set; a failure (say Postgres restarting) is logged and retried."""
    while not stop.is_set():
        try:
            worked = await work_once(deps)
        except Exception:  # the loop must outlive a dropped connection
            log.exception("worker.error", worker_id=deps.worker_id)
            worked = False
        if not worked:
            with suppress(TimeoutError):
                await asyncio.wait_for(stop.wait(), poll_seconds)


async def work_once(deps: RunDeps, *, renew_seconds: float = RENEW_SECONDS) -> bool:
    """Claim and execute one run; False when the queue was empty."""
    async with deps.pool.connection() as conn:
        run = await claim_next_run(conn, deps.worker_id, deps.lease_seconds)
    if run is None:
        return False
    log.info("run.claimed", run_id=str(run.id), attempt=run.attempts)
    await _execute_with_heartbeat(run, deps, renew_seconds)
    return True


async def _execute_with_heartbeat(run: Run, deps: RunDeps, renew_seconds: float) -> None:
    """Keep the lease alive during slow queries; abandon the run if another worker took it."""
    task = asyncio.create_task(execute_run(run, deps=deps))
    try:
        while True:
            done, _ = await asyncio.wait({task}, timeout=renew_seconds)
            if done:
                task.result()
                return
            async with deps.pool.connection() as conn:
                owned = await renew_lease(conn, run.id, deps.worker_id, deps.lease_seconds)
            if not owned:
                log.warning("run.lease_lost", run_id=str(run.id))
                return
    finally:
        # Never leave the run executing unsupervised, whether the lease was lost or renewing failed.
        if not task.done():
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
