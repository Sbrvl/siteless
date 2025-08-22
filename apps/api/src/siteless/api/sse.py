"""Live run progress over Server-Sent Events, replayed from the event log on reconnect."""

import asyncio
from collections.abc import AsyncIterable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from fastapi.sse import EventSourceResponse, ServerSentEvent

from siteless.api.deps import PoolDep
from siteless.db.queue import TERMINAL, events_since, get_run

POLL_SECONDS = 0.5
router = APIRouter(tags=["runs"])


async def _existing_run(run_id: UUID, pool: PoolDep, response: Response) -> UUID:
    # Checked in a dependency: once the stream has started, a 404 can no longer be sent.
    # Headers too: the web server gzips what it proxies, holding every event until the run ends;
    # no-transform opts the stream out (FastAPI's own no-cache stays, the two fields combine).
    response.headers["Cache-Control"] = "no-transform"
    async with pool.connection() as conn:
        if await get_run(conn, run_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, f"No run {run_id}")
    return run_id


@router.get("/runs/{run_id}/events", response_class=EventSourceResponse)
async def run_events(
    run_id: Annotated[UUID, Depends(_existing_run)],
    request: Request,
    pool: PoolDep,
    last_event_id: Annotated[int | None, Header()] = None,
) -> AsyncIterable[ServerSentEvent]:
    """Every event after `Last-Event-ID` (all of them without it); ends once the run has."""
    after = last_event_id or 0
    while not await request.is_disconnected():
        async with pool.connection() as conn:
            run = await get_run(conn, run_id)
            events = await events_since(conn, run_id, after)
        for event in events:
            after = event.id
            yield ServerSentEvent(data=event.payload, event=event.kind, id=str(event.id))
        # The final status event is written before the run is marked finished.
        if run is None or (run.status in TERMINAL and not events):
            return
        await asyncio.sleep(POLL_SECONDS)
