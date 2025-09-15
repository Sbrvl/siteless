<h1 align="center">siteless</h1>

<p align="center">
  <strong>Find local businesses with no website, anywhere in the world, with the reason for every lead.</strong>
</p>

<p align="center">
  <a href="https://github.com/Sbrvl/siteless/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Sbrvl/siteless/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Sbrvl/siteless/actions/workflows/evals.yml"><img alt="Evals" src="https://github.com/Sbrvl/siteless/actions/workflows/evals.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-informational"></a>
  <img alt="Python 3.13+" src="https://img.shields.io/badge/python-3.13%2B-informational">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-informational">
</p>

<p align="center">
  <img src="docs/demo.gif" alt="In Find, a search for plumbers in Montreal: the plan is drawn on the map, a progress card runs, the leads land on the list and the map, and a place is added to the CRM. In the CRM, the leads table, the lead's page with a drafted email pitch, and the lead dragged to Contacted on the pipeline" width="720">
  <br><em>Demo mode, synthetic sample data. <a href="docs/demo.mp4">Watch it as a video</a>.</em>
</p>

siteless is a self-hosted lead finder for digital agencies, web designers and freelancers. Type a trade and a
place ("plumbers in Lisbon"), or draw an area on the map. siteless plans the searches a local
would make, in the languages people there search in, across the towns that cover the area. It
then finds the businesses, keeps the ones with no website or only a social page, scores each one
with plain-language reasons, and puts them on a map. From there you open a lead, draft a pitch
from its facts, and track it in a small CRM: a leads table, a pipeline board, lists and follow-ups.

It needs no paid service: places come from OpenStreetMap, plans from a bundled gazetteer and
trade dictionary, pitches from templates. Google Maps listings (through Serper) and an LLM are
optional upgrades.

## Who it's for

Digitalization agencies, web studios and freelance developers who sell websites, booking
systems, online ordering and other software to local firms that are behind on tech. The
businesses that most need that work are the ones hardest to find with a web search, because
they have no website to find. siteless finds them from where they do show up, the map, and
tells you why each one is worth a call: no site at all or only a social page, real reviews, a
reachable phone number.

## Screens

siteless has two workspaces, switched at the top of every screen (`g m` and `g c` from the
keyboard). **Find** is the map: plan a search, run it, and add the places worth calling to the
CRM. **The CRM** has no map: a table of your leads, the pipeline board, lists and follow-ups, and a
page for each lead. Two colours keep one meaning each, red for a lead and blue for what you can
click ([design system](docs/design.md)). Every screen has a dark theme and a phone layout, and
works from the keyboard (`?` lists the shortcuts).

| | |
| --- | --- |
| <img src="docs/screenshots/run.png" alt="Find: a finished run, leads ranked by score in the panel, red pins on the map of Laval, each with Add to CRM or In CRM" width="430"><br>**Find:** a run's leads on the map, one click to the CRM | <img src="docs/screenshots/plan-dark.png" alt="The plan for plumbers in Montreal in dark mode: search terms in English and French, and the towns drawn as circles" width="430"><br>**The plan:** terms and towns, priced before anything runs |
| <img src="docs/screenshots/crm-leads.png" alt="The CRM's leads table: name, trade, city, status, rating, phone, last activity and next follow-up, with filters for status, list and trade" width="430"><br>**CRM leads:** sort, filter, select, move in bulk | <img src="docs/screenshots/lead-dark.png" alt="A lead's page in dark mode: contact details, why it's a lead, the stage, the follow-up, the pitch, a small map and the activity" width="430"><br>**A lead:** stage, notes, follow-up, pitch and history on one page |
| <img src="docs/screenshots/pipeline-dark.png" alt="The pipeline board in dark mode with New, Contacted, Meeting, Won and Lost columns" width="430"><br>**The pipeline:** drag a card, or press 1 to 5 | <img src="docs/screenshots/follow-ups.png" alt="Follow-ups: overdue, due today and upcoming, each with Done" width="430"><br>**Follow-ups:** overdue, today, the next seven days |
| <img src="docs/screenshots/area-shape-dark.png" alt="A shape drawn over Laval in dark mode, with the plan for that area in the panel" width="430"><br>**An area:** draw a shape, or search the visible map | <img src="docs/screenshots/run-phone.png" alt="The same run on a phone: the map on top, the results in a bottom sheet" width="200"> <img src="docs/screenshots/crm-leads-phone-dark.png" alt="The CRM's leads on a phone in dark mode" width="200"><br>**On a phone** |

Each screenshot exists in light and dark in [docs/screenshots](docs/screenshots), taken from the
app in demo mode on a fresh database seeded by `apps/web/scripts/seed-demo.mjs`.

## Free by default

| Step | Free, built in | Optional upgrade |
| --- | --- | --- |
| Where to search | [GeoNames](https://www.geonames.org/) gazetteer: 34,000 cities, loaded once into Postgres | An LLM, which also reads postal codes and addresses |
| What to search for | [`trades.yaml`](apps/api/src/siteless/trades.yaml): 92 trades in 16 languages | An LLM, which writes more tailored terms |
| Finding places | OpenStreetMap through the [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) | [Serper](https://serper.dev) Google Maps listings, with ratings and reviews |
| Pitches | Templates in English, French, German, Spanish, Portuguese, Italian and Dutch | An LLM drafter, held to the same facts by a checker |

With no keys, a fresh install plans with the gazetteer and searches OpenStreetMap: real leads,
nothing paid. The trade-off is coverage. OpenStreetMap lists fewer small businesses than Google
and has no reviews, and its "no website" means no website is tagged, which is weaker evidence
than a Google profile without one. Every lead shows its source, and its reasons say which it is.
Details: [docs/planning.md](docs/planning.md) and [docs/place-sources.md](docs/place-sources.md).

## Quickstart

Requires Docker.

```bash
git clone https://github.com/Sbrvl/siteless.git
cd siteless
docker compose up --build
```

Open <http://localhost:3000>. The first start downloads the GeoNames gazetteer (about 3 MB) in
the background; until it is loaded, plans answer that it is not ready yet. Ports are published
on `127.0.0.1` only.

To try it offline on recorded sample data instead, copy [`.env.example`](.env.example) to `.env`,
set `DEMO_MODE=true`, and start it again.
Running it on a server: [docs/deploy.md](docs/deploy.md).

### From source

Requires Python 3.13 with [uv](https://docs.astral.sh/uv/), Node 22 with pnpm, and Docker for
Postgres.

```bash
make setup                                                   # Python dependencies and git hooks
make db                                                      # Postgres 18 on 127.0.0.1:5432
(cd apps/web && pnpm install)
(cd apps/api && uv run siteless migrate && uv run siteless gazetteer load)
make dev                                                     # the API, the worker and the web app
```

## Configuration

Every variable is optional and documented in [`.env.example`](.env.example). The API reads them
once at startup and refuses to start on a contradictory setting, with a message that says what
to change ([`settings.py`](apps/api/src/siteless/settings.py)).

| Variable | Default | What it does |
| --- | --- | --- |
| `DEMO_MODE` | `false` | `true` replays recorded, synthetic plans and listings: no network, nothing spent |
| `PLACE_SOURCE` | `auto` | `auto` (Serper when `SERPER_API_KEY` is set, else OpenStreetMap), `osm` or `serper` |
| `OVERPASS_URL` | two public instances | Overpass endpoints, comma-separated, tried in order; self-host for heavy use |
| `PLANNER` | `auto` | `auto` (the LLM when `LLM_API_KEY` is set, else free), `llm` or `deterministic` |
| `PITCH_DRAFTER` | `auto` | `auto` (the LLM when `LLM_API_KEY` is set, else templates), `llm` or `template` |
| `SERPER_API_KEY` | empty | Optional. Google Maps listings through [Serper](https://serper.dev), 3 credits a query |
| `LLM_API_KEY` | empty | Optional. Key for any OpenAI-compatible API, used by the planner and the pitch drafter |
| `LLM_BASE_URL`, `LLM_MODEL` | `https://api.openai.com/v1`, `gpt-5-mini` | The LLM's endpoint and model |
| `RUN_MAX_QUERIES` | `150` | Most searches one run may make |
| `RUN_MAX_USD`, `SERPER_RPS` | `1.00`, `5` | Serper spend cap per run, enforced by the worker, and requests per second |
| `API_TOKEN` | empty | Bearer token for the API and the HTTP MCP server, at least 32 characters; required when `API_HOST` is not local |
| `API_HOST`, `API_PORT` | `127.0.0.1`, `8000` | Where the API listens |
| `DATABASE_URL` | local Postgres | Postgres connection string |
| `WEB_ORIGIN`, `API_PUBLIC_URL`, `API_PRIVATE_NETWORK`, `LOG_JSON` | see `.env.example` | CORS origin, base URL for export links, Docker's private network, JSON logs |

The web app reads `API_URL` (where to reach the API, at build time) and `API_TOKEN`, which it
adds to API calls on the server, so the token never reaches the browser.

## How it works

1. **Plan.** `POST /plans` resolves the place to a country, its languages and the towns that
   cover it, and crosses them with the trade's local terms. The plan is capped at
   `RUN_MAX_QUERIES`, priced, stored and drawn on the map before anything runs.
2. **Run.** `POST /runs` queues it. A worker claims it from Postgres with `FOR UPDATE SKIP LOCKED`
   under a renewable lease, so a crashed worker's run is picked up by another.
3. **Judge.** Each place's links are labelled no website, social page only, or has a site, with
   the evidence; phones are validated, categories normalised, and leads scored 0 to 100 with one
   reason per factor.
4. **Store and stream.** Places are deduplicated across queries and runs, and progress streams
   to the browser over SSE, resumable after a reconnect.
5. **Use.** Open a lead, draft a pitch, move it through New, Contacted, Meeting, Won and Lost,
   set a follow-up, save it to a list, and export CSV, HubSpot CSV or JSON. Or drive it from
   Claude, Cursor or any MCP client ([docs/mcp.md](docs/mcp.md)).

More in [docs/architecture.md](docs/architecture.md). Every design decision and its trade-off
is in [docs/decisions.md](docs/decisions.md).

## Development

```bash
make check                                  # ruff, ruff format, mypy --strict
make test                                   # pytest (needs Postgres, see CONTRIBUTING.md)
cd apps/web && pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm test:e2e                               # Playwright; E2E_STACK=1 adds the full-stack specs
```

The planner and pitch evals are described in [docs/evals.md](docs/evals.md). Read
[CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and
[SECURITY.md](SECURITY.md) to report a vulnerability.

## Use it responsibly

siteless is a research tool. It never sends messages and never collects personal email
addresses. Anti-spam and privacy rules differ by country (CASL in Canada, CAN-SPAM in the US,
the GDPR and PECR in Europe); check the ones where you and your leads are before any cold
outreach.

## Data and attribution

- Place data for the free planner: [GeoNames](https://www.geonames.org/), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Places in free mode: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
  available under the [ODbL](https://opendatacommons.org/licenses/odbl/).
- Map tiles: [OpenFreeMap](https://openfreemap.org/), with [OpenMapTiles](https://openmaptiles.org/)
  data from OpenStreetMap.
- Google Maps listings, when enabled, come through [Serper](https://serper.dev), a third-party
  API not affiliated with Google.

## License

[MIT](LICENSE).
