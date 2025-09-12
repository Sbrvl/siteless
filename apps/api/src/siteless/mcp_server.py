"""The MCP server: plan, start, watch and export runs from Claude, Cursor or any MCP client.

Tools call the same service functions as the HTTP API, so a run started here shows up in the
web app (decision D3). stdio needs no token; Streamable HTTP requires API_TOKEN (decision D8).
"""

import hmac
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from importlib.metadata import version
from typing import Annotated, Any, Literal
from uuid import UUID

import uvicorn
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, Field
from starlette.responses import PlainTextResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from siteless import service
from siteless.cost import CostEstimate
from siteless.db import leads as lead_store
from siteless.db import lists, pipeline
from siteless.db.leads import PlaceRow
from siteless.db.lists import ListName, PlaceList, UnknownPlacesError
from siteless.db.migrate import apply_migrations
from siteless.db.pipeline import PipelineFilters
from siteless.db.places import PresenceFilter
from siteless.db.pool import Conn, create_pool
from siteless.db.queue import TERMINAL, Run, RunStatus
from siteless.exporters import EXPORTS, ExportFormat
from siteless.models import Language, PlaceStatus, Presence
from siteless.pitch.facts import Channel
from siteless.planner import PlanningError
from siteless.runner import RunCost
from siteless.settings import Settings

type Pool = AsyncConnectionPool[Conn]

TOP_LEADS = 10
CARDS_PER_COLUMN = 10
# Bigger exports would flood the model's context; it gets the download link instead.
EXPORT_INLINE_MAX_CHARS = 50_000

WILDCARD_HOSTS = frozenset({"0.0.0.0", "::"})  # noqa: S104 (compared, not bound)

POLL_UNTIL_FINISHED = (
    f"Poll get_run every few seconds until the status is one of {', '.join(sorted(TERMINAL))}. "
    "If it is not done, tell the user the error and share the leads found so far."
)

INSTRUCTIONS = f"""\
siteless finds local businesses with no real website (no site, or only a social page) on \
Google Maps, and explains each lead. Always call plan_leads first, show the user the plan and \
its cost estimate, and only call find_leads after they agree to spend it. \
{POLL_UNTIL_FINISHED} Use export_run for the full list. get_pipeline shows where every \
place stands (new, contacted, meeting, won, lost); add_to_list saves places to a named list. \
draft_pitch writes an email or call pitch for a place from its facts only; show it to the user \
to copy and send themselves (siteless never sends)."""


class PlanOut(BaseModel):
    plan_id: UUID
    niche: str
    region: str
    mode: Literal["demo", "live"] = Field(description="demo replays recorded data and is free")
    sub_niches: list[str]
    cities: list[str]
    queries: list[str] = Field(description="Every Google Maps search the run would make")
    estimate: CostEstimate = Field(description="Serper credits and US dollars the run would cost")
    server_max_usd: float = Field(description="RUN_MAX_USD: live runs above it are refused")
    next_step: str


class RunStarted(BaseModel):
    run_id: UUID
    status: RunStatus
    estimate: CostEstimate
    next_step: str


class Progress(BaseModel):
    queries_done: int
    queries_total: int
    leads: int
    no_website: int
    social_only: int


class TopLead(BaseModel):
    id: int = Field(description="The place id, for add_to_list")
    name: str
    presence: Presence
    score: int
    reasons: list[str]
    phone: str | None
    city: str


class RunSummary(BaseModel):
    run_id: UUID
    niche: str
    region: str
    status: RunStatus
    error: str | None
    progress: Progress
    cost: RunCost
    top_leads: list[TopLead] = Field(description=f"The {TOP_LEADS} best leads, best first")


class Card(BaseModel):
    id: int = Field(description="The place id, for add_to_list")
    name: str
    city: str
    presence: Presence
    score: int
    phone: str | None
    follow_up_at: str | None = Field(description="YYYY-MM-DD, when one is planned")


class Column(BaseModel):
    status: PlaceStatus
    count: int
    cards: list[Card] = Field(
        description=f"Up to {CARDS_PER_COLUMN}: soonest follow-up first, then best score"
    )


class PipelineOut(BaseModel):
    list_name: str | None = Field(description="The list the board was filtered to, if any")
    columns: list[Column]


class ListAdded(BaseModel):
    list_id: int
    list_name: str
    created: bool = Field(description="True when no list had this name, so one was made")
    added: list[int] = Field(description="Place ids added by this call")
    already_on_list: list[int]
    place_count: int


class ExportOut(BaseModel):
    run_id: UUID
    format: ExportFormat
    leads: int
    content: str | None = Field(description="The export itself, or null when it is too large")
    download_url: str | None = Field(
        description="GET it from the siteless API (with the API token); null when the server "
        "listens on every interface and API_PUBLIC_URL is not set"
    )


def create_server(settings: Settings) -> MCPServer[Pool]:
    @asynccontextmanager
    async def lifespan(_: MCPServer[Pool]) -> AsyncIterator[Pool]:
        async with create_pool(settings.database_url) as pool:
            async with pool.connection() as conn:
                await apply_migrations(conn)
            yield pool

    server: MCPServer[Pool] = MCPServer(
        "siteless",
        instructions=INSTRUCTIONS,
        version=version("siteless"),
        lifespan=lifespan,
        # Logging is configured by the CLI, on stderr, so stdio's stdout stays protocol-only.
        log_level=None,
    )
    _register_tools(server, settings)
    return server


def _register_tools(server: MCPServer[Pool], settings: Settings) -> None:
    @server.tool()
    async def plan_leads(niche: str, region: str, ctx: Context[Pool, Any]) -> PlanOut:
        """Plan a lead search and price it. Spends no search credits.

        Call this first. Show the user the cities, the number of queries and the cost estimate,
        and ask before calling find_leads with the returned plan_id.

        Args:
            niche: The kind of business, such as "plumber" or "hair salon".
            region: Where to look: a city, metro area or province, such as "Montreal".
        """
        async with _pool(ctx).connection() as conn:
            try:
                stored = await service.make_plan(conn, settings, niche, region)
            except PlanningError as exc:
                raise ToolError(str(exc)) from exc
        return PlanOut(
            plan_id=stored.id,
            niche=stored.niche,
            region=stored.region,
            mode="demo" if settings.demo_mode else "live",
            sub_niches=[term.text for term in stored.plan.sub_niches],
            cities=[city.name for city in stored.plan.cities],
            queries=[query.q for query in stored.plan.queries()],
            estimate=stored.estimate,
            server_max_usd=settings.run_max_usd,
            next_step="Show the estimate to the user; call find_leads only once they agree.",
        )

    @server.tool()
    async def find_leads(
        plan_id: UUID,
        max_usd: Annotated[float, Field(gt=0, allow_inf_nan=False)],
        ctx: Context[Pool, Any],
    ) -> RunStarted:
        """Start the search for a plan from plan_leads; with Serper this spends real credits.

        Only call it after the user has seen the plan_leads estimate and agreed. It refuses when
        the estimate is above max_usd or the server's RUN_MAX_USD. The run happens in the
        background: poll get_run with the returned run_id.

        Args:
            plan_id: The plan_id returned by plan_leads.
            max_usd: The most the user agreed to spend, in US dollars.
        """
        async with _pool(ctx).connection() as conn:
            try:
                run = await service.start_run(conn, settings, plan_id, max_usd=max_usd)
            except (service.NotFoundError, service.OverBudgetError) as exc:
                raise ToolError(str(exc)) from exc
        return RunStarted(
            run_id=run.id,
            status=run.status,
            estimate=CostEstimate.model_validate(run.estimate),
            next_step=POLL_UNTIL_FINISHED,
        )

    @server.tool()
    async def get_run(run_id: UUID, ctx: Context[Pool, Any]) -> RunSummary:
        """A run's status, progress, cost so far and its best leads with the reasons for each.

        Args:
            run_id: The run_id returned by find_leads.
        """
        async with _pool(ctx).connection() as conn:
            return await _summarise(conn, run_id)

    @server.tool()
    async def export_run(
        run_id: UUID, ctx: Context[Pool, Any], format: ExportFormat = "csv"
    ) -> ExportOut:
        """Every lead of a run as CSV, HubSpot company-import CSV, or JSON.

        Large exports return only a download_url, to keep them out of the conversation.

        Args:
            run_id: The run_id returned by find_leads.
            format: csv, hubspot or json.
        """
        async with _pool(ctx).connection() as conn:
            await _require_run(conn, run_id)
            leads = await lead_store.run_leads(conn, run_id)
        render, _, _ = EXPORTS[format]
        body = render(leads).decode("utf-8")
        inline = len(body) <= EXPORT_INLINE_MAX_CHARS
        base = api_base_url(settings)
        return ExportOut(
            run_id=run_id,
            format=format,
            leads=len(leads),
            content=body if inline else None,
            download_url=f"{base}/runs/{run_id}/export?format={format}" if base else None,
        )

    @server.tool()
    async def get_pipeline(
        ctx: Context[Pool, Any],
        list_name: str | None = None,
        presence: PresenceFilter = "lead",
        q: str | None = None,
    ) -> PipelineOut:
        """Where the places in the user's CRM stand: each status with its count and first places.

        Only places added to the CRM (explicitly, or by a list, call or pitch) are counted;
        places a search found but nobody added are left out.

        Args:
            list_name: Only places on this saved list (any case).
            presence: lead (no website or social only, the default), none, social_only,
                has_site, or any for every place.
            q: Only places whose name, city or address contains this text.
        """
        async with _pool(ctx).connection() as conn:
            saved = await _require_list(conn, list_name) if list_name else None
            filters = PipelineFilters(list_id=saved.id if saved else None, presence=presence, q=q)
            board = await pipeline.board(conn, filters, limit=CARDS_PER_COLUMN)
        columns = [
            Column(status=column.status, count=column.count, cards=list(map(_card, column.cards)))
            for column in board.columns
        ]
        return PipelineOut(list_name=saved.name if saved else None, columns=columns)

    @server.tool()
    async def add_to_list(
        list_name: ListName,
        place_ids: Annotated[list[int], Field(min_length=1, max_length=500)],
        ctx: Context[Pool, Any],
    ) -> ListAdded:
        """Save places to a named list, making the list if no list has that name yet.

        Args:
            list_name: The list, such as "Laval plumbers to call"; matched ignoring case.
            place_ids: Place ids from get_run's top_leads or get_pipeline's cards.
        """
        async with _pool(ctx).connection() as conn:
            try:
                change, created = await lists.add_to_named_list(conn, list_name, place_ids)
            except (UnknownPlacesError, lists.ListNameTakenError) as exc:
                raise ToolError(str(exc)) from exc
        return ListAdded(
            list_id=change.list.id,
            list_name=change.list.name,
            created=created,
            added=change.changed,
            already_on_list=sorted(set(place_ids) - set(change.changed)),
            place_count=change.list.place_count,
        )

    @server.tool()
    async def draft_pitch(
        place_id: int,
        ctx: Context[Pool, Any],
        channel: Channel = "email",
        language: Language | None = None,
    ) -> PitchOut:
        """Draft an outreach pitch for a place from the facts siteless holds about it only.

        It replaces the place's previous pitch for that channel and is logged in its activity.
        siteless never sends it: show it to the user to copy.

        Args:
            place_id: A place id from get_run's top_leads or get_pipeline's cards.
            channel: email (subject and body) or call (an opener and three talking points).
            language: A language code such as fr; by default the language the place was
                searched in. en, fr, de, es, pt, it and nl are supported; others get English.
        """
        async with _pool(ctx).connection() as conn:
            try:
                pitch = await service.draft_pitch(conn, settings, place_id, channel, language)
            except (service.NotFoundError, service.HasWebsiteError) as exc:
                raise ToolError(str(exc)) from exc
        return PitchOut.model_validate(pitch.model_dump())


class PitchOut(BaseModel):
    place_id: int
    channel: Channel
    language: str
    subject: str = Field(description="Email subject; empty for a call")
    body: str = Field(description="The email body, or what to say when the call is answered")
    talking_points: list[str]
    drafter: Literal["template", "llm"]
    notes: list[str]


def _card(place: PlaceRow) -> Card:
    return Card(
        id=place.id,
        name=place.name,
        city=place.city,
        presence=place.presence,
        score=place.score,
        phone=place.phone_e164 or place.phone,
        follow_up_at=place.follow_up_at and place.follow_up_at.isoformat(),
    )


async def _require_list(conn: Conn, name: str) -> PlaceList:
    saved = await lists.find_list(conn, name)
    if saved is None:
        names = ", ".join(f'"{each.name}"' for each in await lists.all_lists(conn)) or "none yet"
        raise ToolError(f'No list named "{name}"; the lists are: {names}')
    return saved


def _pool(ctx: Context[Pool, Any]) -> Pool:
    return ctx.request_context.lifespan_context


async def _require_run(conn: Conn, run_id: UUID) -> Run:
    try:
        return await service.require_run(conn, run_id)
    except service.NotFoundError as exc:
        raise ToolError(str(exc)) from exc


async def _summarise(conn: Conn, run_id: UUID) -> RunSummary:
    run = await _require_run(conn, run_id)
    leads = await lead_store.run_leads(conn, run_id)
    # The final run.cost lacks the queries-done count, so progress always reads the newest event.
    latest = await service.latest_cost(conn, run_id) or {}
    progress = Progress(
        queries_done=int(latest.get("done", 0)),
        queries_total=int(run.estimate["queries"]),
        leads=len(leads),
        no_website=sum(lead.presence is Presence.NONE for lead in leads),
        social_only=sum(lead.presence is Presence.SOCIAL_ONLY for lead in leads),
    )
    top = [
        TopLead(
            id=lead.id,
            name=lead.name,
            presence=lead.presence,
            score=lead.score,
            reasons=lead.reasons,
            phone=lead.phone_e164 or lead.phone,
            city=lead.city,
        )
        for lead in leads[:TOP_LEADS]
    ]
    return RunSummary(
        run_id=run.id,
        niche=run.niche,
        region=run.region,
        status=run.status,
        error=run.error,
        progress=progress,
        cost=RunCost.model_validate(run.cost or latest),
        top_leads=top,
    )


def api_base_url(settings: Settings) -> str | None:
    """API_PUBLIC_URL, else the bind address; None for a wildcard bind no client can reach."""
    if settings.api_public_url is not None:
        return str(settings.api_public_url).rstrip("/")
    if settings.api_host in WILDCARD_HOSTS:
        return None
    host = settings.api_host
    host = f"[{host}]" if ":" in host else host
    return f"http://{host}:{settings.api_port}"


def require_bearer(app: ASGIApp, token: str) -> ASGIApp:
    """Refuse every HTTP request that does not carry `Authorization: Bearer <token>`."""
    expected = f"Bearer {token}".encode()

    async def guarded(scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            given = dict(scope["headers"]).get(b"authorization", b"")
            if not hmac.compare_digest(given, expected):
                refusal = PlainTextResponse(
                    "Missing or wrong bearer token; send 'Authorization: Bearer <API_TOKEN>'",
                    status_code=401,
                    headers={"WWW-Authenticate": "Bearer"},
                )
                await refusal(scope, receive, send)
                return
        await app(scope, receive, send)

    return guarded


def run_stdio(settings: Settings) -> None:
    create_server(settings).run()


def run_http(settings: Settings, *, port: int) -> None:
    """Serve Streamable HTTP at /mcp; refuses to start without API_TOKEN."""
    if settings.api_token is None:
        msg = "siteless mcp --http needs API_TOKEN (a random string of at least 32 characters)"
        raise SystemExit(msg)
    app = create_server(settings).streamable_http_app(host=settings.api_host)
    guarded = require_bearer(app, settings.api_token.get_secret_value())
    uvicorn.run(guarded, host=settings.api_host, port=port, log_config=None)
