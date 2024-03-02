# Decision log

Each decision below was answered independently by five reviewers with different priorities
(staff engineer, product designer, security reviewer, a hiring manager skimming the repo,
and a skeptical freelancer who would actually use the tool). Where they disagreed, the
disagreement and the tie-break are recorded. Research behind these calls is in
[research.md](research.md).

## D1. No hosted demo; a keyless demo mode instead

**Decision:** self-hosted only. `docker compose up` with no keys starts in demo mode, which
replays recorded, synthetic Serper and LLM responses and labels every screen "Demo data".

**Why:** unanimous. A hosted demo on the maintainer's keys invites credit abuse, needs auth
and spend caps, and turns the maintainer into a processor of strangers' data. A demo that
works with zero setup gives a reader the same proof in two minutes. The recordings double as
test and eval fixtures.

**Constraint from security review:** fixtures are synthetic (invented names and 555 numbers),
never real businesses.

## D2. Job queue: Postgres, hand-rolled, no Redis

**Decision:** each run row is its own job. Workers claim with `SELECT ... FOR UPDATE SKIP
LOCKED`, hold a lease that expires, and retry up to a maximum attempt count before marking
the run failed. Progress is written to a `run_events` table; the API streams it over SSE and
replays from `Last-Event-ID` after a reconnect.

**Why:** unanimous on Postgres. One fewer service to run and secure, runs survive restarts,
and paid work is never lost in memory. The staff engineer's caveat is adopted: if the queue
code grows past roughly 150 lines, switch to `procrastinate` rather than grow a framework.

**Rejected:** Redis (arq/RQ), because it is an extra port and service for one queue; in-process
asyncio tasks, because a crash loses a run that already spent credits.

## D3. Monorepo, one Python package

**Decision:** `apps/api` (uv, Python package `siteless`) and `apps/web` (pnpm, Next.js). The
Python package has three entry points sharing one service layer: `siteless api`,
`siteless worker`, `siteless mcp`. API and worker ship as one image with different commands.

**Why:** unanimous. One clone, one README, one compose file, one settings module where keys and
spend caps are enforced. A run started from Claude over MCP shows up live in the UI because
both go through the same service layer.

## D4. OpenAI Agents SDK, not LangGraph

**Decision:** keep the OpenAI Agents SDK already used by the original app. The planner and the
critic are two agents with Pydantic `output_type`s, wrapped behind one function,
`plan_search(niche, region) -> SearchPlan`, which the evals call directly. The provider is any
OpenAI-compatible endpoint (`LLM_BASE_URL`, `LLM_MODEL`), defaulting to OpenAI.

**Why:** planner followed by critic is a straight line, not a graph. LangGraph would be
name-dropping (hiring-manager and staff-engineer views agree). Hiding the SDK behind one
function keeps it swappable.

**Security constraint:** the plan is validated and capped (sub-niches x cities x pages) before a
single paid Serper call. That cap, not the UI, is the real spend control.

## D5. Tracing is optional; cost and progress are always in Postgres

**Decision:** every run records its Serper calls, LLM tokens and dollars in Postgres and shows
them in the UI. Langfuse is an opt-in exporter (set `LANGFUSE_*` keys). The Agents SDK's own
trace export is disabled unless the user opts in.

**Why:** the freelancer view: "needing a tracing account to start is a reason to uninstall".
The security view: traces contain business names and phone numbers, so they must not leave the
machine by default. Langfuse over LangSmith because it is open source and self-hostable, which
matches a self-hosted tool.

## D6. Web presence: three labels, each with reasons

**Decision:** classify each place as `none` (no web presence), `social_only` (the listed
"website" is Facebook, Instagram, a booking page, a directory or a free Google business.site
page) or `has_site`. Every classification stores the signals that fired, and the UI shows them.
The website field is normalised first (strip Google `/url?q=` redirects).

**Why:** research found this is the feature users judge the tool on. A wrong "no website" lead
costs the user credibility on a cold call (designer, freelancer). Competitor issue trackers show
redirect URLs breaking naive checks.

**Deferred to the roadmap:** paid verification (an extra Serper web search per lead, priced in
the estimate). The heuristics ship first; the paid check can be measured against them.

## D7. Database access: psycopg 3 and SQL, not an ORM

**Split:** the hiring-manager, designer and security views leaned to SQLAlchemy 2 + Alembic; the
staff engineer argued for psycopg 3 with SQL; the freelancer had no preference.

**Decision:** psycopg 3 (async pool) with parameterised SQL in one repository module, Pydantic
row models, and numbered plain-SQL migrations applied by a small runner.

**Why:** the work this app does in the database is Postgres-specific: `ON CONFLICT` upserts,
`pg_trgm` similarity for fuzzy dedupe, `FOR UPDATE SKIP LOCKED`, `LISTEN/NOTIFY`. Written in SQL
these are readable and reviewable; through an ORM they are escape hatches. The hiring-manager
view's real concern was "pick one and justify it", which this entry does. The security view's
concern (parameterised SQL, allowlisted sort columns) is a review rule in either case.

**pgvector: not used.** Category normalisation is a mapping table over Google's place types, and
fuzzy dedupe is a trigram problem. Unanimous that adding embeddings here would be name-dropping.

## D8. Auth: localhost by default, one optional token

**Decision:** the API binds to 127.0.0.1. If `SITELESS_API_TOKEN` is set (at least 32
characters, compared in constant time), the API requires it as a bearer token and may bind to
other addresses; without a token it refuses to bind to a non-local address. MCP over stdio needs
no token; MCP over HTTP uses the same token. CORS allows only the configured web origin.
Postgres is never published outside the compose network. No user accounts.

**Why:** unanimous. Accounts are a product of their own and not needed for a self-hosted tool.

## D9. Three features beyond the brief

1. **Cost estimate before every run, and a hard spend cap** enforced in the worker.
2. **"New since last run"**: re-running a search marks places not seen before, which no
   open-source competitor offers (paid tools charge for it).
3. **Lead score from 0 to 100 with plain-language reasons** (presence label, review volume and
   rating, phone validity, category fit).

**Why:** all five views picked the same three. Research found cost surprises dominate negative
reviews of commercial tools, and diffing exists only behind paywalls.

**Rejected:** CRM push (stores third-party OAuth tokens; a HubSpot-ready CSV covers it),
schedules (spend money unattended), map drawing (city chips are faster), a per-lead compliance
checklist (noise; the README and export header state the user's obligations instead).

## D10. Frontend data: React Query against the API, typed from OpenAPI

**Decision:** the browser talks to the FastAPI service directly using a client generated from
its OpenAPI schema (`openapi-typescript`), with a CI check that the generated types are current.
Live progress uses `EventSource`. Server components render only the page shell.

**Why:** unanimous. Proxying through Next.js route handlers duplicates the API, makes SSE
fragile, and would create a server that holds the token.

## D11. Exports

CSV is UTF-8 with a BOM so Excel keeps accents (freelancer view), and every cell starting with
`= + - @`, tab or carriage return is escaped against formula injection (security view). JSON is
the API's own schema. The CRM format matches HubSpot's company import columns. Every export
carries a header comment pointing to the anti-spam obligations.

## D12. Process substitutions

The brief asked for Poteto's adversarial-review and unslop, gstack and compound-engineering
skills. They are not installed in this environment. Each PR is instead reviewed by a fresh
reviewer agent that has not seen the work (architecture, correctness, simplicity) and by the
Codex CLI, with findings posted as line comments on the PR.

## D13. Name

The project is renamed from "Google-Maps-Scraper" to **siteless**: it does not scrape Google,
and the old name put a trademark in the repo name. Research found an unrelated repository
created in December 2026 with the same name and a similar pitch (0 stars, README only). This is
not a blocker for a GitHub repository name, but it is flagged in [blockers.md](blockers.md) for
the maintainer to decide before publishing.
