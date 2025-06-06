<h1 align="center">siteless</h1>

<p align="center">
  <strong>Find local businesses with no real website, with the reason for every lead.</strong>
</p>

<p align="center">
  <a href="https://github.com/Sbrvl/siteless/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Sbrvl/siteless/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Sbrvl/siteless/actions/workflows/evals.yml"><img alt="Evals" src="https://github.com/Sbrvl/siteless/actions/workflows/evals.yml/badge.svg"></a>
  <img alt="Coverage" src="https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/Sbrvl/siteless/badges/coverage.json">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-informational"></a>
</p>

<p align="center">
  <img src="docs/screenshots/demo.gif" alt="Searching for plumbers in Montreal: the plan appears, then leads stream onto the list and the map" width="900">
  <br><em>A demo-mode search for plumbers in Montreal: plan, live run, lead details, triage and export.
  <a href="docs/screenshots/demo.mp4">Watch it as a video</a>.</em>
</p>

siteless is a self-hosted lead discovery engine for web designers and agencies. You type a niche
and a place anywhere in the world ("plumbers in Lisbon"). An AI planner turns that into the
searches a local would make, in the languages people there search in, across the towns that cover
the area. siteless runs them through the
[Serper](https://serper.dev) Maps API, removes duplicates, and keeps the businesses that have no
website, or only a Facebook page or a directory listing, each with a score and plain-language
reasons. Results stream into a map and a list while the run is in progress, and any MCP client
(Claude, Cursor) can drive it as a tool.

## Why it exists

Existing tools return raw listings: 75 to 80% off-category results, the same business three
times, "no website" leads that turn out to have one, and bills that surprise you. siteless is
built around the opposite: an [evaluated](docs/evals.md) planner and critic that keep queries on
target, deduplication that never merges two different businesses, three presence labels with
evidence, a cost estimate and hard cap before any paid call, and "new since last run" so a repeat
search shows only what changed. The research behind these choices is in
[docs/research.md](docs/research.md), and every design decision is in
[docs/decisions.md](docs/decisions.md).

## Quickstart

Requires Docker. No API keys are needed: without them siteless runs in demo mode on recorded,
synthetic data and spends nothing.

```bash
git clone https://github.com/Sbrvl/siteless.git
cd siteless
docker compose up --build
```

Open <http://localhost:3000> and try one of the demo searches. To search for real, copy
`.env.example` to `.env`, add a Serper key and an LLM key, and run `docker compose up` again.

## How it works

```mermaid
flowchart LR
    UI["Web app<br/>Next.js"] -- "/api (same origin)" --> API["API<br/>FastAPI"]
    MCP["MCP clients<br/>Claude, Cursor"] --> MCPS["MCP server"]
    API --> SVC["Service layer"]
    MCPS --> SVC
    SVC --> PLAN["Planner + critic<br/>OpenAI Agents SDK"]
    SVC --> PG[("Postgres<br/>runs, events, places,<br/>Serper cache")]
    W["Worker"] -- "claims runs<br/>SKIP LOCKED" --> PG
    W --> SERP["Serper Maps API"]
    W --> ENR["Presence, phone,<br/>category, score"]
    API -- "SSE progress" --> UI
```

1. **Plan.** `POST /plans` asks a planner agent to resolve the place to a country, then for
   sub-niche terms in the local language(s) and the cities covering the area. A critic agent drops duplicates and off-target terms, with
   a reason for each. The plan is capped at `RUN_MAX_QUERIES`, priced, and shown to you before
   anything is spent.
2. **Run.** `POST /runs` queues the plan. A worker claims it from Postgres with
   `FOR UPDATE SKIP LOCKED` under a renewable lease, so a crashed worker's run is picked up by
   another, and queries already paid for come back from the Postgres cache.
3. **Search.** The async Serper client rate-limits, retries with backoff, coalesces identical
   in-flight queries and records the credits each response reports. The run stops as `capped`
   before it would exceed `RUN_MAX_USD`.
4. **Judge.** Each place's website field is normalised (Google redirects unwrapped, international
   domains encoded) and labelled `none`, `social_only` or `has_site`, with the signals that fired.
   Phones are validated, categories normalised, and leads scored 0 to 100 with one reason per
   factor. Off-category results are scored down, not hidden.
5. **Store.** Leads are upserted by place ID, then phone, then name similarity at the same
   address, city and region (`pg_trgm`). Two different place IDs are never merged. A place seen for
   the first time is marked new.
6. **Stream.** Progress is an ordered event log per run. The browser follows it over SSE and
   resumes with `Last-Event-ID` after a reconnect.
7. **Use.** Triage leads (new, contacted, skipped, won), add notes, and export CSV (Excel-safe),
   HubSpot-ready CSV or JSON. Or ask Claude: see [docs/mcp.md](docs/mcp.md).

More detail and the trade-offs are in [docs/architecture.md](docs/architecture.md).

## Screens

Plans are drawn on the map before anything is spent; leads are triaged from a map or a table.
Every screen has a dark theme and a phone layout. Each state (empty, loading, errors) is in
[docs/screenshots/states](docs/screenshots/states), and the design system is in
[docs/design.md](docs/design.md).

| Plan | Run on the map |
| --- | --- |
| <img src="docs/screenshots/plan.png" alt="Plan for plumbers in Montreal: search terms in English and French and eight cities drawn as circles" width="440"> | <img src="docs/screenshots/run-map.png" alt="Finished run: leads ranked by score in a list beside a map of Laval" width="440"> |
| **Lead table with filters** | **Place card (dark)** |
| <img src="docs/screenshots/run-table.png" alt="Lead table with a filter rail, checkboxes and status column" width="440"> | <img src="docs/screenshots/place-card-dark.png" alt="Place card in dark mode with call, copy phone, status and the reasons for the score" width="440"> |

## Configuration

Every variable is in [`.env.example`](.env.example) with a comment.

| Variable | Default | What it does |
| --- | --- | --- |
| `SERPER_API_KEY` | empty | Serper key. Empty means demo mode. |
| `LLM_API_KEY` | empty | Key for the planner's LLM. Required for live runs. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible endpoint with JSON-schema structured output. |
| `LLM_MODEL` | `gpt-5-mini` | Model name at that provider. |
| `RUN_MAX_QUERIES` | `150` | Most Serper requests one run may make. |
| `RUN_MAX_USD` | `1.00` | Most a run may spend; enforced by the worker. |
| `SERPER_RPS` | `5` | Serper requests per second. |
| `DATABASE_URL` | local Postgres | Postgres connection string. |
| `API_HOST`, `API_PORT` | `127.0.0.1`, `8000` | Where the API listens. Any other host requires `API_TOKEN`. |
| `API_TOKEN` | empty | Bearer token, at least 32 characters. The web app adds it server-side. |
| `API_PRIVATE_NETWORK` | `false` | Allows a non-loopback `API_HOST` without a token on a private network; Docker Compose sets it. |
| `API_PUBLIC_URL` | empty | Base URL for export links the MCP server returns, when the API is reached from another machine. |
| `WEB_ORIGIN` | `http://localhost:3000` | Origin allowed by CORS. |

### Getting the keys

- **Serper:** sign up at [serper.dev](https://serper.dev). New accounts get 2,500 free credits;
  the key is on the dashboard.
- **LLM:** an OpenAI key from [platform.openai.com/api-keys](https://platform.openai.com/api-keys),
  or any OpenAI-compatible provider whose API supports JSON-schema structured output.

## What it costs

siteless itself is free. A live run pays two providers:

| Item | Price | Typical run |
| --- | --- | --- |
| Serper Maps search | 3 credits per request; credits cost $1.00 to $0.30 per 1,000 | 50 queries ≈ 150 credits ≈ $0.15 |
| Planner and critic | a few thousand tokens per plan on a small model | well under $0.01 |

The plan shows the estimate before you start, and `RUN_MAX_USD` stops a run that would exceed it.
Repeat queries within seven days are served from the cache for free. Demo mode costs nothing.

## Development

```bash
make setup   # Python dependencies and git hooks
make db      # a local Postgres 18 in Docker
make dev     # migrations, then the API, the worker and the web app
make check   # ruff, ruff format, mypy --strict
make test    # pytest
```

The web app's checks run from `apps/web`: `pnpm lint`, `pnpm typecheck`, `pnpm test` and
`pnpm test:e2e`. CI runs all of them, the planner evals, end-to-end tests against the full stack,
and a gitleaks secret scan. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Ethics and legal

siteless helps you find businesses that may want a website. It is a research tool: it never sends
messages, never collects personal email addresses, and never loads Google pages itself. This
section is not legal advice; check the rules where you and your recipients are.

**Where the data comes from.** siteless calls the [Serper](https://serper.dev) API, a third-party
service [not affiliated with Google](https://serper.dev/terms). Serper's terms ask you not to
resell raw results as they are. siteless stores only public business information (name, address,
phone, category, rating, listed website). It respects rate limits and caps its own spending.

**Email in Canada (CASL).** A commercial email needs consent. An address a business
published itself, without a "no solicitation" note, can give implied consent for messages relevant
to its business, but [the CRTC says](https://crtc.gc.ca/eng/com500/faq500.htm) an address copied
into a list by a third party does not create consent on its own. Every message must identify you
and include a working unsubscribe that you honour within 10 business days.

**Calls in Canada.** Calls to businesses are exempt from the National Do Not Call List,
but you must still [register as a telemarketer](https://crtc.gc.ca/eng/phone/telemarketing/reg.htm),
keep your own do-not-call list, say who you are and call only during permitted hours. A sole
trader's mobile number may count as a consumer line.

**US.** [CAN-SPAM](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)
applies to business email: honest headers, a postal address and a working opt-out.

**EU and UK.** Under the GDPR, sole traders are people: marketing to them needs a
[legitimate-interest assessment](https://gdpr-info.eu/recitals/no-47/) and respect for their
[right to object](https://gdpr-info.eu/art-21-gdpr/). In the UK, unsolicited marketing email to
sole traders also falls under [PECR](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/).

**Australia.** The [Spam Act 2003](https://www.acma.gov.au/avoid-sending-spam) requires consent,
identification and an unsubscribe for commercial email and SMS.

Other countries have their own rules; check them before you contact anyone.

## Limitations

- The planner is evaluated on cases across six continents, but quality varies by language and by
  how well the maps data covers an area.
- "No website" means none is listed on the business's maps profile. siteless does not search the
  web for a site the listing omits; that verification is on the roadmap.
- The recorded eval outputs are hand-written. The live eval job regenerates them with a real model
  and needs an `LLM_API_KEY` secret ([docs/evals.md](docs/evals.md)).
- One worker runs one run at a time. Scale out by starting more workers.

## Roadmap

- Optional paid verification of "no website" leads with a web search, priced in the estimate.
- More eval cases per language, and per-country legal notes in the UI.
- Saved searches that re-run and notify you about new businesses.

## Licence

[MIT](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
