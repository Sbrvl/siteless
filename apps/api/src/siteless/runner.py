"""Execute one claimed run: search each query of its plan, enrich, store, report progress."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx2
import structlog
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, computed_field

from siteless.categories import normalise_category
from siteless.cost import SERPER_USD_PER_CREDIT, CostEstimate, cost_label
from siteless.db import queue
from siteless.db.cache import PostgresCache
from siteless.db.pool import Conn
from siteless.db.queue import Run, RunStatus
from siteless.db.repo import upsert_leads
from siteless.enrich import enrich
from siteless.fixtures import replay_transport
from siteless.models import SourceName
from siteless.osm import HTTP_TIMEOUT_SECONDS, USER_AGENT, OverpassSource
from siteless.planner import SearchPlan
from siteless.serper import MAPS_CREDITS_PER_REQUEST, MemoryCache, SerperClient
from siteless.settings import Settings
from siteless.sources import (
    PlaceSearch,
    PlaceSource,
    SourceError,
    SourceRejectedError,
    place_searches,
)

SERPER_FIXTURES_DIR = Path(__file__).resolve().parents[2] / "fixtures" / "serper"
LEASE_SECONDS = 60.0
SERPER_TIMEOUT_SECONDS = 20.0
# Replayed fixtures make no network call, so demo runs are not rate limited.
DEMO_RPS = 1000.0
log = structlog.get_logger(__name__)

type Outcome = tuple[RunStatus, str | None]


class RunCost(BaseModel):
    queries: int = 0
    credits: int = 0
    usd: float = 0.0
    source: SourceName = "serper"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def label(self) -> str:
        return cost_label(self.source, self.credits, self.usd)


@dataclass(frozen=True, kw_only=True)
class RunDeps:
    pool: AsyncConnectionPool[Conn]
    source: PlaceSource
    settings: Settings
    worker_id: str
    lease_seconds: float = LEASE_SECONDS
    # False in demo mode and for OpenStreetMap: neither costs anything.
    paid: bool = True


class LeaseLostError(Exception):
    """Another worker took the run over; this one must stop without touching it."""


@asynccontextmanager
async def serper_client(
    settings: Settings, pool: AsyncConnectionPool[Conn]
) -> AsyncIterator[SerperClient]:
    """A live client with the Postgres cache, or in demo mode one that replays fixtures."""
    if settings.serper_api_key is None:
        transport = replay_transport(SERPER_FIXTURES_DIR)
        async with httpx2.AsyncClient(transport=transport) as http:
            # Demo results stay out of the shared cache so they never leak into live runs.
            yield SerperClient("demo", http=http, rps=DEMO_RPS, cache=MemoryCache())
        return
    async with httpx2.AsyncClient(timeout=SERPER_TIMEOUT_SECONDS) as http:
        key = settings.serper_api_key.get_secret_value()
        yield SerperClient(key, http=http, rps=settings.serper_rps, cache=PostgresCache(pool))


@asynccontextmanager
async def place_source(
    settings: Settings, pool: AsyncConnectionPool[Conn]
) -> AsyncIterator[PlaceSource]:
    """The one place a run's source is chosen: OpenStreetMap, or Serper (live or demo)."""
    if settings.demo_mode or settings.active_place_source == "serper":
        async with serper_client(settings, pool) as serper:
            yield serper
        return
    headers = {"User-Agent": USER_AGENT}
    async with httpx2.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, headers=headers) as http:
        urls = [str(url) for url in settings.overpass_url]
        yield OverpassSource(urls, http=http, cache=PostgresCache(pool))


async def execute_run(run: Run, *, deps: RunDeps) -> None:
    """Run to a terminal status, unless another worker takes it over (then leave it alone)."""
    bound = log.bind(run_id=str(run.id), worker_id=deps.worker_id)
    # A retried run carries on from what earlier attempts spent, now replayed from the cache.
    cost = RunCost.model_validate(run.cost or {})
    cost.source = deps.source.name
    failures: list[str] = []
    try:
        status, error = await _search_plan(run, deps, cost, failures)
    except LeaseLostError:
        bound.warning("run.lease_lost")
        return
    except SourceRejectedError as exc:
        status, error = RunStatus.FAILED, str(exc)
    except Exception as exc:  # noqa: BLE001 - any crash must end the run as failed, not stuck
        bound.exception("run.crashed")
        status, error = RunStatus.FAILED, f"Unexpected error, see the worker log: {exc}"
    try:
        await _finish(run, deps, (status, error), cost, failed_queries=len(failures))
    except LeaseLostError:
        bound.warning("run.lease_lost")
        return
    bound.info("run.finished", status=status.value, credits=cost.credits, error=error)


async def _search_plan(run: Run, deps: RunDeps, cost: RunCost, failures: list[str]) -> Outcome:
    plan = SearchPlan.model_validate(run.plan)
    # The English niche matches Google's English labels (D17); a plan without one uses the niche.
    niche_category = normalise_category([plan.niche_en, run.niche])
    searches = place_searches(plan, niche_category)
    refusal = _cap_refusal(len(searches), CostEstimate.model_validate(run.estimate), deps)
    if refusal is not None:
        return RunStatus.CAPPED, refusal
    async with deps.pool.connection() as conn:
        if not await queue.set_status(conn, run.id, deps.worker_id, RunStatus.SEARCHING):
            raise LeaseLostError
    await _event(run, deps, "status", {"status": RunStatus.SEARCHING, "queries": len(searches)})
    for index, search in enumerate(searches):
        stop = await _checkpoint(run, deps, cost)
        if stop is not None:
            return stop
        # Sent before the search: a busy free instance can take a minute to answer one.
        started = {"term": search.query.term, "city": search.query.city, "index": index + 1}
        await _event(run, deps, "query_started", {**started, "source": deps.source.name})
        error = await _search_query(run, deps, cost, search)
        if error is not None:
            failures.append(error)
        await _event(run, deps, "cost", {**cost.model_dump(), "done": index + 1})
    if searches and len(failures) == len(searches):
        return RunStatus.FAILED, f"Every query failed; the last one with: {failures[-1]}"
    return RunStatus.DONE, None


def _cap_refusal(query_count: int, estimate: CostEstimate, deps: RunDeps) -> str | None:
    settings = deps.settings
    if query_count > settings.run_max_queries:
        return (
            f"The plan has {query_count} queries, over RUN_MAX_QUERIES={settings.run_max_queries}"
        )
    if deps.paid and estimate.usd > settings.run_max_usd:
        return (
            f"The plan is estimated at ${estimate.usd:.2f}, over RUN_MAX_USD={settings.run_max_usd}"
        )
    return None


async def _checkpoint(
    run: Run, deps: RunDeps, cost: RunCost
) -> tuple[RunStatus, str | None] | None:
    """Between queries: stop if cancelled, if the lease is gone, or if the next query would
    push the spend over the cap."""
    async with deps.pool.connection() as conn:
        if await queue.is_cancel_requested(conn, run.id):
            return RunStatus.CANCELLED, None
        if not await queue.renew_lease(conn, run.id, deps.worker_id, deps.lease_seconds):
            raise LeaseLostError
    next_usd = MAPS_CREDITS_PER_REQUEST * SERPER_USD_PER_CREDIT
    if deps.paid and cost.usd + next_usd > deps.settings.run_max_usd:
        limit = deps.settings.run_max_usd
        return (
            RunStatus.CAPPED,
            f"Stopped at ${cost.usd:.3f}: one more query would pass RUN_MAX_USD={limit}",
        )
    return None


async def _search_query(run: Run, deps: RunDeps, cost: RunCost, search: PlaceSearch) -> str | None:
    """Search one query and store its leads; returns the error message when it failed."""
    query = search.query
    try:
        result = await deps.source.search(search)
    except SourceRejectedError:
        raise
    except SourceError as exc:
        await _event(run, deps, "error", {"query": query.q, "message": str(exc)})
        return str(exc)
    if not result.cached:
        cost.queries += 1
        cost.credits += result.credits if deps.paid else 0
        cost.usd = round(cost.credits * SERPER_USD_PER_CREDIT, 6)
    leads = [enrich(place, niche_category=search.niche_category) for place in result.places]
    async with deps.pool.connection() as conn, conn.transaction():
        # Raising rolls the leads back: a worker that lost the run must not write to it.
        if not await queue.save_cost(conn, run.id, deps.worker_id, cost.model_dump()):
            raise LeaseLostError
        stored = await upsert_leads(conn, run.id, leads, niche_category=search.niche_category)
    done = {"query": query.q, "language": query.language, "places": len(leads)}
    capped = {"cached": result.cached, "truncated": result.truncated}
    await _event(run, deps, "query_done", {**done, **capped})
    await _event(run, deps, "leads", stored.model_dump())
    return None


async def _event(run: Run, deps: RunDeps, kind: str, payload: dict[str, Any]) -> None:
    async with deps.pool.connection() as conn:
        if await queue.append_event(conn, run.id, deps.worker_id, kind, payload) is None:
            raise LeaseLostError


async def _finish(
    run: Run, deps: RunDeps, outcome: Outcome, cost: RunCost, *, failed_queries: int
) -> None:
    """Record the outcome; raises LeaseLostError when another worker owns the run by now."""
    status, error = outcome
    # The event goes first so a stream that sees the run finished has already got it.
    final = {"status": status, "error": error, "failed_queries": failed_queries}
    await _event(run, deps, "status", final)
    async with deps.pool.connection() as conn:
        if not await queue.finish_run(
            conn, run.id, deps.worker_id, status, error, cost.model_dump()
        ):
            raise LeaseLostError
