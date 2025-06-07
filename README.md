# siteless

Find local businesses with no real website, anywhere in the world, with the reason for every lead.

You type a trade and a place ("plumbers in Lisbon"). siteless plans the searches a local would
make, finds the businesses, keeps the ones with no website (or only a social page), scores each
with plain-language reasons, and streams them onto a map and a list. You triage them in a small
CRM, draft pitches, and export CSV. Any MCP client (Claude, Cursor) can drive it too.

## Free by default

siteless runs without paying anyone. With no keys at all, a fresh install plans with the bundled
GeoNames gazetteer and a built-in dictionary of 92 trades in 16 languages, and finds places on
OpenStreetMap through the Overpass API: real leads, nothing paid. A Serper key (Google Maps
listings) and an LLM key (more tailored plans and pitches) are optional upgrades.

The trade-off: OpenStreetMap lists fewer businesses than Google, has no reviews, and its "no
website" means **no website tagged**, weaker evidence than a Google profile without one. Every
lead shows its source. See [docs/place-sources.md](docs/place-sources.md).

## Quickstart

Requires Docker.

```bash
git clone https://github.com/Sbrvl/siteless.git
cd siteless
docker compose up --build
```

Open <http://localhost:3000> and search. The first start downloads the gazetteer (about 3 MB).
To try it on recorded sample data instead of the live network, set `DEMO_MODE=true` in `.env`.
Running it on a server: [docs/deploy.md](docs/deploy.md).

## Configuration

Every variable is in [`.env.example`](.env.example) with a comment. The main ones:

| Variable | Default | What it does |
| --- | --- | --- |
| `DEMO_MODE` | `false` | `true` replays recorded sample plans and listings instead of searching |
| `PLACE_SOURCE` | `auto` | `auto` (Serper with a key, else OpenStreetMap), `osm` or `serper` |
| `OVERPASS_URL` | two public instances that allow any project | Overpass endpoints, comma-separated, tried in order; self-host for heavy use |
| `SERPER_API_KEY` | empty | Optional. Google Maps listings through [Serper](https://serper.dev) |
| `PLANNER` | `auto` | `auto` plans with the LLM when `LLM_API_KEY` is set, otherwise for free; `llm` always uses the LLM (and needs the key); `deterministic` always plans for free |
| `LLM_API_KEY` | empty | Optional. Any OpenAI-compatible provider; reads postal codes and writes more tailored terms |
| `LLM_BASE_URL`, `LLM_MODEL` | OpenAI, `gpt-5-mini` | The LLM's endpoint and model |
| `RUN_MAX_QUERIES`, `RUN_MAX_USD` | `150`, `1.00` | Caps per run; paid searches stop before exceeding them |
| `API_TOKEN` | empty | Bearer token for the API; the web app adds it server-side |

## Documentation

- [docs/planning.md](docs/planning.md): how the free and LLM planners work
- [docs/place-sources.md](docs/place-sources.md): OpenStreetMap and Serper, usage policies, self-hosting Overpass
- [docs/deploy.md](docs/deploy.md): running on a server
- [docs/mcp.md](docs/mcp.md): using siteless from Claude or Cursor
- [docs/evals.md](docs/evals.md), [docs/decisions.md](docs/decisions.md), [docs/research.md](docs/research.md)

## Development

```bash
make setup   # Python dependencies and git hooks
make db      # a local Postgres 18 in Docker
make dev     # migrations, then the API, the worker and the web app
make check   # ruff, ruff format, mypy --strict
make test    # pytest
```

Web checks run from `apps/web`: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. See
[CONTRIBUTING.md](CONTRIBUTING.md).

Place data from [GeoNames](https://www.geonames.org/) (CC BY 4.0) and
[OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).

## Licence

[MIT](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
