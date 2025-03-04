"""What the HTTP API and the MCP server both do: plan, start a run, read it back (decision D3)."""

from typing import Any
from uuid import UUID

from siteless.cost import SERPER_USD_PER_CREDIT, estimate_cost
from siteless.db import pitches as pitch_store
from siteless.db import queue
from siteless.db.pitches import StoredPitch
from siteless.db.plans import StoredPlan, get_plan, save_plan
from siteless.db.pool import Conn
from siteless.db.queue import Run
from siteless.deterministic_planner import DeterministicPlanner, locate_cities
from siteless.gazetteer.pg import PgGazetteer
from siteless.models import Presence
from siteless.pitch.drafting import draft_pitch as write_pitch
from siteless.pitch.drafting import resolve_language
from siteless.pitch.facts import Channel
from siteless.planner import SearchPlan, Where, plan_search
from siteless.serper import MAPS_CREDITS_PER_REQUEST
from siteless.settings import Settings


class NotFoundError(LookupError):
    """No plan or run with that id."""


class NoStoredPlanError(LookupError):
    """The run predates stored plans, so it cannot be run again."""


class OverBudgetError(ValueError):
    """The plan's estimate is above the caller's limit or the server's RUN_MAX_USD."""


class HasWebsiteError(ValueError):
    """The place has its own website, so there is nothing to pitch."""


async def make_plan(conn: Conn, settings: Settings, niche: str, where: Where) -> StoredPlan:
    """Plan and price a search of a region or a map area, then store it; spends no Serper
    credits. May raise PlanningError."""
    plan = await _plan(conn, settings, niche, where)
    estimate = estimate_cost(
        plan,
        credits_per_query=MAPS_CREDITS_PER_REQUEST,
        usd_per_credit=SERPER_USD_PER_CREDIT,
        source=settings.active_place_source,
    )
    return await save_plan(conn, plan, estimate)


async def _plan(conn: Conn, settings: Settings, niche: str, where: Where) -> SearchPlan:
    """Demo mode replays, then the configured planner: the model, or the free one (D24)."""
    if settings.demo_mode:
        return await plan_search(niche, where, settings=settings)
    gazetteer = PgGazetteer(conn)
    if settings.planner_kind == "llm":
        # OpenStreetMap searches around each city, so a city the model left unplaced is placed.
        return await locate_cities(await plan_search(niche, where, settings=settings), gazetteer)
    planner = DeterministicPlanner(gazetteer)
    return await planner.plan(niche, where, max_queries=settings.run_max_queries)


async def start_run(
    conn: Conn, settings: Settings, plan_id: UUID, *, max_usd: float | None = None
) -> Run:
    """Queue a run of a stored plan, refusing it when its estimate is over budget."""
    stored = await get_plan(conn, plan_id)
    if stored is None:
        msg = f"No plan {plan_id}; make a plan first"
        raise NotFoundError(msg)
    usd = stored.estimate.usd
    if max_usd is not None and usd > max_usd:
        msg = f"The plan is estimated at ${usd:.2f}, over your limit of ${max_usd:.2f}"
        raise OverBudgetError(msg)
    # Demo and OpenStreetMap runs spend nothing, so the server cap does not apply to them.
    if settings.paid_search and usd > settings.run_max_usd:
        msg = f"The plan is estimated at ${usd:.2f}, over RUN_MAX_USD=${settings.run_max_usd:.2f}"
        raise OverBudgetError(msg)
    run_id = await queue.enqueue_run(
        conn,
        stored.niche,
        stored.region,
        stored.country,
        stored.plan.model_dump(),
        stored.estimate.model_dump(),
        plan_id=stored.id,
    )
    return await require_run(conn, run_id)


async def rerun(conn: Conn, settings: Settings, run_id: UUID) -> Run:
    """Queue a new run of the plan an earlier run was started from, with the same checks."""
    run = await require_run(conn, run_id)
    if run.plan_id is None:
        msg = f"Run {run_id} has no stored plan to run again; make a new plan with POST /plans"
        raise NoStoredPlanError(msg)
    return await start_run(conn, settings, run.plan_id)


async def require_run(conn: Conn, run_id: UUID) -> Run:
    run = await queue.get_run(conn, run_id)
    if run is None:
        msg = f"No run {run_id}"
        raise NotFoundError(msg)
    return run


async def latest_cost(conn: Conn, run_id: UUID) -> dict[str, Any] | None:
    """The newest `cost` event's payload: the cost so far of a run that has not finished."""
    cursor = await conn.execute(
        "SELECT payload FROM run_events WHERE run_id = %s AND kind = 'cost' "
        "ORDER BY id DESC LIMIT 1",
        (run_id,),
    )
    row = await cursor.fetchone()
    return None if row is None else dict(row[0])


async def draft_pitch(
    conn: Conn, settings: Settings, place_pk: int, channel: Channel, language: str | None = None
) -> StoredPitch:
    """Draft a pitch from the place's facts, store it as the channel's latest and log it."""
    facts = await pitch_store.place_facts(conn, place_pk)
    if facts is None:
        msg = f"No place {place_pk}"
        raise NotFoundError(msg)
    if facts.presence is Presence.HAS_SITE:
        msg = f"{facts.name} has its own website; pitches are for places without one"
        raise HasWebsiteError(msg)
    written_in, notes = resolve_language(language, facts.plan_language)
    pitch = await write_pitch(facts, channel, written_in, settings=settings)
    pitch = pitch.model_copy(update={"notes": [*notes, *pitch.notes]})
    return await pitch_store.save_pitch(conn, place_pk, pitch)
