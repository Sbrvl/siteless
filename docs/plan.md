# siteless implementation plan

**Goal:** turn a ~900-line Streamlit script into siteless, a self-hostable engine that finds
local businesses with no real web presence, explains each lead, and can be driven from a web UI
or from any MCP client.

**Architecture:** a Python package (`apps/api`, package `siteless`) with three entry points over
one service layer: a FastAPI API, a worker that executes runs claimed from a Postgres queue, and
an MCP server. A Next.js app (`apps/web`) talks to the API with a client generated from its
OpenAPI schema and follows runs live over SSE. With no keys configured, everything runs on
recorded synthetic fixtures (demo mode).

**Tech stack:** Python 3.13, FastAPI (built-in SSE), Pydantic v2 + pydantic-settings, httpx2,
psycopg 3, PostgreSQL 18 with `pg_trgm`, OpenAI Agents SDK, `mcp` v2 (`MCPServer`), phonenumbers, structlog;
Next.js (App Router), TypeScript strict, Tailwind v4, TanStack Query and Table, MapLibre with
OpenFreeMap tiles, motion, cmdk; Docker Compose; GitHub Actions.

**Spec:** [decisions.md](decisions.md) (what and why), [research.md](research.md) (evidence),
and the design brief in research.md section 4.

## Global constraints

- Python: `mypy --strict`, `ruff check` + `ruff format`, no `print`, no bare or silent `except`.
- TypeScript: `strict: true`, eslint + prettier, no `any`.
- Config is validated at startup with pydantic-settings; a missing key switches to demo mode,
  it never crashes deep inside a run.
- Logs are structured (structlog, JSON in containers). API keys are `SecretStr` and never logged.
- No paid call happens before the plan is validated against the caps: at most
  `RUN_MAX_QUERIES` (default 150) Serper requests and `RUN_MAX_USD` (default 1.00) per run.
- Fixtures are synthetic: invented business names, `555` phone numbers, no real people.
- No personal information, no AI-authorship marks, conventional commit messages.
- Every PR: description of the why, a test plan, screenshots for UI changes with the design board
  cited, green CI, a fresh reviewer agent plus Codex review posted as line comments, fixes as
  follow-up commits, a reply on each comment, then merge.

## Review focus

The inputs no single PR's happy path exercises, most likely to hurt a user first:

1. A listed "website" that is a Google redirect (`/url?q=`), a Facebook page or a
   `business.site` page: a redirect is unwrapped and judged by its target, and social or free
   builder pages never count as a real website (PR 4 tests each).
2. The same business returned by two queries with different place IDs or slightly different
   names ("Plomberie Roy" vs "Plomberie Roy Inc."): stored once (PR 6 test).
3. Serper returning 429 or 5xx mid-run, or the worker being killed mid-run: the run resumes or
   fails cleanly without losing leads, and queries already paid for are served from the Postgres
   cache on retry (PR 3, PR 6 and PR 7 tests).
4. An LLM plan with hundreds of queries or off-target terms: capped and filtered before any paid
   call (PR 5 test and eval).
5. A business name starting with `=` or containing accents, exported to CSV and opened in Excel:
   escaped and readable (PR 7 test).

---

## PR 1. docs: research, decisions and plan

This document, [decisions.md](decisions.md), [research.md](research.md),
[blockers.md](blockers.md), and the "before" screenshot. Verification: gitleaks CI green.

## PR 2. chore(api): Python service skeleton and CI

**Files:** `apps/api/pyproject.toml`, `apps/api/src/siteless/{__init__,settings,logging,cli}.py`,
`apps/api/tests/test_settings.py`, `.pre-commit-config.yaml`, `.github/workflows/ci.yml`,
`Makefile`, `.env.example` (rewritten).

**Interfaces produced:**
- `class Settings(BaseSettings)` with `serper_api_key: SecretStr | None`,
  `llm_api_key: SecretStr | None`, `llm_base_url: str = "https://api.openai.com/v1"`,
  `llm_model: str = "gpt-5-mini"`, `database_url: str`, `api_host: str = "127.0.0.1"`, `api_port: int = 8000`,
  `api_token: SecretStr | None`, `web_origin: str = "http://localhost:3000"`,
  `run_max_queries: int = 150`, `run_max_usd: float = 1.00`, `serper_rps: float = 5.0`,
  `api_private_network: bool = False`. Langfuse settings arrive with the tracing work in PR 5.
  (`search_country` was removed when search went worldwide: the planner resolves the country, D17.)
  Property `demo_mode: bool` is true when `serper_api_key` is unset or blank. A validator refuses
  a non-local `api_host` without an `api_token` of at least 32 characters unless
  `api_private_network` is set (compose only, D8). Logging and the CLI arrive with their first
  caller in PR 7, and the Postgres CI service with the schema in PR 6.
- `get_settings() -> Settings` (cached).
- `configure_logging(json: bool) -> None`.
- CLI `siteless {api,worker,mcp,migrate}` (subcommands filled in by later PRs).

**Tests:** demo mode when no Serper key; non-local host without token raises; short token
raises; secrets do not appear in `repr(settings)`.

**CI jobs:** `api` (uv sync --locked, ruff, mypy, pytest with a Postgres 17 service),
`gitleaks` (existing).

## PR 3. feat(api): domain models and async Serper client

**Files:** `siteless/models.py`, `siteless/serper.py`, `siteless/fixtures.py`,
`apps/api/fixtures/serper/*.json`, `tests/test_serper.py`.

**Interfaces produced:**
- `class SearchQuery(BaseModel)`: `term: str`, `city: str`, `region: str = ""`,
  `country: Country` (ISO 3166-1 alpha-2), `language: Language = "en"` (BCP-47 primary code),
  `page: int = 1`; property `q -> str` ("{term} {city}, {region}", without a blank or repeated
  region). Worldwide since D17.
- `class Place(BaseModel)`: `place_id: str | None`, `cid: str | None`, `name: str`,
  `address: str`, `latitude: float | None`, `longitude: float | None`, `phone: str | None`,
  `website: str | None`, `types: list[str]`, `rating: float | None`, `review_count: int`,
  `source_query: SearchQuery`.
- `class SerperResult(BaseModel)`: `places: list[Place]`, `credits: int`, `cached: bool`.
- `class SerperClient`: `__init__(api_key: str, *, http: httpx.AsyncClient, rps: float,
  cache: SerperCache)`, `async search_maps(query: SearchQuery) -> SerperResult`,
  `credits_used: int`. Rate limited with an async token bucket, retries 429/5xx/timeouts with
  exponential backoff and jitter (max 4 attempts), raises `SerperError` with a clear message on
  401/403 or after retries.
- `class SerperCache(Protocol)`: `async get(key: str) -> list[dict] | None`,
  `async set(key: str, places: list[dict]) -> None`; `MemoryCache` implementation here,
  Postgres implementation in PR 6.
- `replay_transport(fixtures_dir: Path) -> httpx.MockTransport` serving fixtures by query
  for demo mode and tests.

**Tests:** parses a fixture into `Place`s; retries a 429 then succeeds; gives up after 4 attempts
with `SerperError`; 401 fails fast with the "check SERPER_API_KEY" message; a cache hit costs
zero credits; requests respect the rate limit (time-controlled).

## PR 4. feat(api): web presence classifier, enrichment and lead score

**Files:** `siteless/presence.py`, `siteless/enrich.py`, `siteless/categories.py`,
`tests/test_presence.py`, `tests/test_enrich.py`.

**Interfaces produced:**
- `class Presence(StrEnum)`: `NONE = "none"`, `SOCIAL_ONLY = "social_only"`,
  `HAS_SITE = "has_site"`.
- `normalise_website(raw: str | None) -> str | None` (unwraps Google `/url?q=`, adds scheme,
  lowercases host, empty to None).
- `classify_presence(website: str | None) -> PresenceVerdict` where
  `PresenceVerdict(label: Presence, signals: list[str])`; social hosts include facebook.com,
  instagram.com, linktr.ee, yelp.*, pagesjaunes.ca, yellowpages.ca, business.site, wixsite and
  booking hosts (fresha, booksy, square.site).
- `normalise_phone(raw: str | None, region: str = "CA") -> PhoneInfo(e164: str | None,
  valid: bool, kind: Literal["mobile","fixed","unknown"])`.
- `normalise_category(types: list[str]) -> str` via a mapping table.
- `score_lead(place: Place, presence: PresenceVerdict, phone: PhoneInfo) -> LeadScore(score:
  int, reasons: list[str])`, 0 to 100, deterministic, each reason a plain sentence.
- `enrich(place: Place) -> Lead` where `Lead` holds the `Place` (composition, so the raw search
  result stays intact) plus `website` (normalised), `presence`, `phone`, `category` and `score`.
  All shared types live in `siteless/models.py`, added at the start of PR 3 so PRs 4 to 6 can
  be built in parallel against them.

**Tests:** table-driven over every host family above; redirect unwrapping; invalid phone;
score monotonic in review count; reasons non-empty.

## PR 5. feat(api): planner and critic agents, cost estimate, evals

**Files:** `siteless/planner.py`, `siteless/cost.py`, `evals/dataset.yaml`, `evals/run_evals.py`,
`evals/recorded/*.json`, `tests/test_planner.py`, `docs/evals.md`.

**Interfaces produced:**
- `class SearchPlan(BaseModel)`: `niche: str`, `region: str`, `sub_niches: list[Term]`,
  `cities: list[City]`, `dropped: list[Dropped]`, method `queries() -> list[SearchQuery]`.
  `Term(text, language)`, `City(name, region)`, `Dropped(text, reason)`.
- `async plan_search(niche: str, region: str, *, settings: Settings) -> SearchPlan`: planner
  agent (structured `output_type`) proposes terms in English and French and cities; critic agent
  removes duplicates and off-target terms with a reason; result capped to
  `settings.run_max_queries`. In demo mode returns the recorded plan.
- `estimate_cost(plan: SearchPlan, *, credits_per_query: int) -> CostEstimate(queries: int,
  credits: int, usd: float)`.

**Evals:** 12 fixed niches with labelled must-include and must-exclude terms. Metrics:
recall of must-include, off-target rate, duplicate rate, French coverage. CI runs the offline
eval on recorded outputs (thresholds: recall >= 0.8, off-target <= 0.1, duplicates = 0);
a `workflow_dispatch` job re-records with a live key.

## PR 6. feat(api): Postgres schema, dedupe and job queue

**Files:** `siteless/db/{pool,migrate,repo,queue}.py`, `siteless/db/migrations/0001_init.sql`,
`tests/db/*`.

**Schema:** `runs` (id uuid, niche, region, status, plan jsonb, estimate jsonb, cost jsonb,
attempts, worker_id, lease_until, cancel_requested, error, created_at, started_at, finished_at),
`run_events` (id bigserial, run_id → runs, kind, payload jsonb, created_at), `places` (id bigserial
primary key, place_id with a unique index where not null, cid, name, address, city, region, lat,
lng, phone_e164, website, presence, signals, category, rating, review_count, score, reasons,
status (new, contacted, skipped, won), note, first_seen_at, last_seen_at), `run_places`
(run_id → runs, place_pk → places.id, is_new, primary key on both), `serper_cache` (key, body,
created_at). `pg_trgm` GIN index on `lower(name || ' ' || address)`.

**Interfaces produced:** `upsert_leads(conn, run_id, leads) -> UpsertResult(new: int,
merged: int)` (exact match on place_id or cid, then on E.164 phone, else trigram similarity
>= 0.75 on name and address within the same city); `claim_next_run(conn, worker_id,
lease_seconds) -> Run | None` (`FOR UPDATE SKIP LOCKED`, reclaims expired leases, gives up after
3 attempts); `renew_lease(conn, run_id, worker_id, lease_seconds) -> bool` (false when another
worker owns the run, which makes the caller stop);
`append_event(conn, run_id, kind, payload)`; `events_since(conn, run_id, after_id)`;
`PostgresCache`.

**Tests:** against a real Postgres (CI service): fuzzy merge of "Plomberie Roy" and
"Plomberie Roy Inc." at the same address; distinct businesses stay distinct; two concurrent
claimers never get the same run; an expired lease is reclaimed.

## PR 7. feat(api): runs API, worker, SSE, exports, new since last run

**Files:** `siteless/runner.py`, `siteless/worker.py`, `siteless/api/{app,routes,sse,auth}.py`,
`siteless/exporters.py`, tests.

**Endpoints:** `POST /plans` (plan + estimate; no Serper spend, and the LLM cost of planning,
a fraction of a cent, is recorded on the plan), `POST /runs` (from a plan),
`GET /runs`, `GET /runs/{id}`, `GET /runs/{id}/leads?presence=&min_score=&sort=`,
`GET /runs/{id}/events` (SSE, honours `Last-Event-ID`), `POST /runs/{id}/cancel`,
`POST /runs/{id}/rerun` (a new run of the same stored plan),
`GET /runs/{id}/export?format=csv|json|hubspot&ids=`, `PATCH /places/{id}` (status and note,
D14), `PATCH /places` (one status for up to 500 places), `GET /health` (reports demo or live
mode, which keys are set, never their values, and the run limits). Sort
fields are allowlisted. Results whose normalised category does not match the niche are kept but
scored down with the reason shown, so off-category junk sinks instead of disappearing. Demo-mode
runs record zero credits and zero dollars.

**Tests:** end-to-end run in demo mode produces leads and events; cancel stops a run; a run
exceeding `run_max_usd` stops with status `capped`; SSE replay after reconnect; CSV has a BOM
and escapes formulas; a second identical run marks zero places new.

## PR 8. feat(mcp): MCP server

Tools `plan_leads(niche, region)` (returns the plan and the cost estimate, spends no Serper
credits), `find_leads(plan_id, max_usd)` (starts the run; refuses when the estimate exceeds
`max_usd` or the server cap), `get_run(run_id)`, `export_run(run_id, format)`; stdio by default, streamable HTTP behind the
API token. Docs in `docs/mcp.md` with Claude Code, Claude Desktop and Cursor config.
Tests with the SDK's in-memory client.

## PR 9a. feat(web): design system, app shell and smart search bar

No data fetching, so it is built in parallel with the backend. Next.js app with design tokens
from the brief (warm neutrals, one terracotta accent, Geist and Instrument Serif, 150 to 250 ms
ease-out), dark mode, the app shell, the three-part search bar (Niche, Where, Filters), the
command palette, and designed empty, loading and error states.
Tests: vitest for the search parser and components, Playwright smoke test.

## PR 9b. feat(web): plan preview and the live run page

The typed API client generated from the OpenAPI schema, the plan preview with the cost
estimate, and the run page: staged progress over SSE, list and map side by side with hover
sync, pins arriving live.

## PR 10. feat(web): leads table, lead status and onboarding

Notion-style leads table (typed columns, filter chips, saved views, side panel with reasons),
lead status and notes, first-run onboarding in three steps, and a settings page. Keys are
never entered or stored in the browser: onboarding and settings show which keys the server has
(from `/health`), how to set each one in `.env`, and a live check.

## PR 11. chore: compose, demo mode by default, docs

`docker-compose.yml` (api, worker, postgres, web; only web and api published, on localhost),
non-root images, removal of the Streamlit app, README (pitch, screenshots, Mermaid architecture,
quickstart, configuration, keys, costs, ethics and legal, limitations, roadmap),
`docs/architecture.md`, `docs/deploy.md`, CONTRIBUTING, SECURITY, issue and PR templates.

## Order and parallelism

PR 1 → PR 2 → PR 3, then PR 4, PR 5 and PR 6 in parallel worktrees, then PR 7, then PR 8 and
PR 9b in parallel, then PR 10 and PR 11. PR 9a runs in parallel with the backend from the start.
