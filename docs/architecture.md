# Architecture

siteless is two applications in one repository: a Python service (`apps/api`) and a Next.js web
app (`apps/web`). The decisions behind each choice, and the alternatives rejected, are in
[decisions.md](decisions.md). How a search is planned is in [planning.md](planning.md), and where
places come from is in [place-sources.md](place-sources.md). This page describes how the parts
fit.

## Components

| Component | Code (`apps/api/src/siteless/`) | Runs as | Responsibility |
| --- | --- | --- | --- |
| API | `api/` | `siteless api` | HTTP and SSE for the web app; validates input, enforces the token |
| Worker | `worker.py`, `runner.py` | `siteless worker` | Claims queued runs and executes them |
| MCP server | `mcp_server.py` | `siteless mcp` | The same operations as tools for AI clients ([mcp.md](mcp.md)) |
| Service layer | `service.py` | in the API and the MCP server | Plan, start a run, read it back; one implementation for both front doors |
| Planners | `deterministic_planner.py`, `gazetteer/`, `trades.py`; `planner.py` | in the API | Free: GeoNames gazetteer and `trades.yaml`. Optional: LLM planner and critic ([planning.md](planning.md)) |
| Place sources | `sources.py`, `osm.py`, `osm_tags.py`; `serper.py` | in the worker | Free: OpenStreetMap through Overpass. Optional: Serper Maps ([place-sources.md](place-sources.md)) |
| Judgement | `presence.py`, `enrich.py`, `categories.py`, `sightings.py` | in the worker | Presence label with evidence, phone, category, score, cross-source matching |
| Pitches | `pitch/` | in the API | Free: templates in 7 languages. Optional: LLM drafter behind a fact checker (D23) |
| Light CRM | `api/crm.py`, `db/pipeline.py`, `db/lists.py`, `db/activity.py` | in the API | Stages, follow-ups, saved lists, activity log, exports (D20) |
| Storage | `db/` | Postgres | Runs, events, plans, places, CRM, pitches, gazetteer, Serper cache |
| Web | `apps/web` | Next.js server | Find: map, search, plan preview, live run, place card. CRM: leads table, lead pages, pipeline board, lists, follow-ups (D26) |

The API, worker and MCP server are one Python package with three entry points over one service
layer, and they ship as one image. A run started from Claude appears live in the web app because
both write to the same tables.

Every paid or optional piece sits behind an interface with a free implementation (D24), chosen by
configuration at startup:

| Interface | Free (default) | Optional | Chosen by |
| --- | --- | --- | --- |
| Planner | GeoNames gazetteer + trade dictionary | LLM planner and critic | `PLANNER`, `LLM_API_KEY` |
| Place source | OpenStreetMap (Overpass) | Serper Maps | `PLACE_SOURCE`, `SERPER_API_KEY` |
| Pitch drafter | Templates | LLM drafter and checker | `PITCH_DRAFTER`, `LLM_API_KEY` |

`DEMO_MODE=true` replays recorded, synthetic plans and places and always drafts pitches from the
templates, so it spends nothing.

## Data model

```mermaid
erDiagram
    plans ||--o{ runs : "started as"
    runs ||--o{ run_events : "emits"
    runs ||--o{ run_places : "found"
    places ||--o{ run_places : "seen in"
    places ||--o{ activity : "has"
    places ||--o{ pitches : "has"
    places ||--o{ list_places : "saved in"
    lists ||--o{ list_places : "holds"
    plans { uuid id  text niche  text region  jsonb plan  jsonb estimate }
    runs { uuid id  text status  text worker_id  timestamptz lease_until  int attempts  bool cancel_requested  jsonb cost }
    run_events { bigint id  text kind  jsonb payload }
    places { bigint id  text place_id  text source  text name  text presence  int score  text status  date follow_up_at  timestamptz crm_added_at }
    run_places { bool is_new }
    serper_cache { text key  jsonb body  timestamptz created_at }
```

The gazetteer lives in its own `gazetteer_*` tables, loaded by `siteless gazetteer load`
([planning.md](planning.md#the-gazetteer)).

## A run, step by step

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant P as Planner
    participant DB as Postgres
    participant W as Worker
    participant S as Place source
    B->>A: POST /plans {niche, region or area}
    A->>P: plan
    P-->>A: terms, cities, dropped (capped)
    A->>DB: save plan + estimate
    A-->>B: plan, estimate
    B->>A: POST /runs {plan_id}
    A->>DB: enqueue run
    B->>A: GET /runs/{id}/events (SSE)
    W->>DB: claim run (SKIP LOCKED, lease)
    loop each query
        W->>DB: renew lease, check cancel
        W->>S: search (OpenStreetMap, or Serper cached and rate limited)
        W->>W: presence, phone, category, score
        W->>DB: upsert places, append event
        A-->>B: event (Last-Event-ID resumable)
    end
    W->>DB: finish run (done, capped, cancelled, failed)
```

## Design choices and trade-offs

- **Postgres is the queue.** No Redis: runs survive restarts, a lease that is not renewed expires
  and another worker resumes the run, and the Serper cache makes the retry free. The cost is
  polling once a second, which is invisible next to search latency.
- **SQL, not an ORM.** Upserts with `ON CONFLICT`, trigram similarity and `SKIP LOCKED` read
  naturally in SQL. All queries are parameterised and sort fields are allowlisted.
- **Single writer per run.** Only the worker holding the lease may append events or finish the
  run. That makes event IDs commit-ordered per run, which is what SSE resumption needs.
- **Plan before spend.** Nothing is searched until a plan is stored and priced. With an LLM, the
  model proposes and deterministic code disposes: the critic can only remove terms, and the cap
  and the cost check are plain Python, not prompts.
- **Free by default.** Each paid service is an upgrade behind an interface, so a fresh install
  finds real places with no keys (D24, D25).
- **Same-origin API.** The browser calls `/api` on the web origin and Next.js rewrites to the API;
  `src/proxy.ts` adds the token on the server. SSE works without CORS and the token never reaches
  the browser.
- **Two workspaces over one table.** Find is the map, with panels over it, for searching and
  judging places; the CRM has no full map (a lead page shows a small static one) and holds only the places the user added (`crm_added_at`),
  in a leads table, lead pages, the pipeline, lists and follow-ups. Both read the same `places`
  rows (D26). Pins are MapLibre GL layers, not DOM markers (D19, D21).

## Quality gates

- API: `ruff`, `mypy --strict` and `pytest` against a real Postgres.
- Evals: recorded planner outputs replayed through the real pipeline, the free planner scored on
  the same cases plus a held-out set, and the template pitches checked for invented facts
  ([evals.md](evals.md)).
- Web: ESLint, Prettier, TypeScript strict, Vitest, and Playwright end-to-end tests against the
  full stack in demo mode.
- gitleaks on every push to `main` and every pull request.
