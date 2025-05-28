# Architecture

siteless is two applications in one repository: a Python service (`apps/api`) and a Next.js web
app (`apps/web`). The decisions behind each choice, and the alternatives rejected, are in
[decisions.md](decisions.md). This page describes how the parts fit.

## Components

| Component | Code | Runs as | Responsibility |
| --- | --- | --- | --- |
| API | `siteless/api/` | `siteless api` | HTTP and SSE for the web app; validates input, enforces the token |
| Worker | `siteless/worker.py`, `runner.py` | `siteless worker` | Claims queued runs and executes them |
| MCP server | `siteless/mcp_server.py` | `siteless mcp` | The same operations as tools for AI clients |
| Planner | `siteless/planner.py` | in the API | Planner and critic agents, query cap |
| Search | `siteless/serper.py` | in the worker | Rate limit, retries, coalescing, credits |
| Judgement | `presence.py`, `enrich.py`, `categories.py` | in the worker | Presence label, phone, category, score |
| Storage | `siteless/db/` | Postgres | Runs, events, plans, places, cache |
| Web | `apps/web` | Next.js server | Search, plan preview, live run, triage |

The API, worker and MCP server are one Python package with three entry points over one service
layer, and they ship as one image. A run started from Claude appears live in the web app because
both write to the same tables.

## Data model

```mermaid
erDiagram
    plans ||--o{ runs : "started as"
    runs ||--o{ run_events : "emits"
    runs ||--o{ run_places : "found"
    places ||--o{ run_places : "seen in"
    plans { uuid id  text niche  text region  jsonb plan  jsonb estimate }
    runs { uuid id  text status  text worker_id  timestamptz lease_until  int attempts  bool cancel_requested  jsonb cost }
    run_events { bigint id  text kind  jsonb payload }
    places { bigint id  text place_id  text name  text address  text city  text region  text presence  int score  text status  text note }
    run_places { bool is_new }
    serper_cache { text key  jsonb body  timestamptz created_at }
```

## A run, step by step

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant P as Planner + critic
    participant DB as Postgres
    participant W as Worker
    participant S as Serper
    B->>A: POST /plans {niche, region}
    A->>P: plan_search
    P-->>A: terms, cities, dropped (capped)
    A->>DB: save plan + estimate
    A-->>B: plan, estimate
    B->>A: POST /runs {plan_id}
    A->>DB: enqueue run
    B->>A: GET /runs/{id}/events (SSE)
    W->>DB: claim run (SKIP LOCKED, lease)
    loop each query
        W->>DB: renew lease, check cancel
        W->>S: maps search (cached, rate limited)
        W->>W: presence, phone, category, score
        W->>DB: upsert leads, append event
        A-->>B: event (Last-Event-ID resumable)
    end
    W->>DB: finish run (done, capped, cancelled, failed)
```

## Design choices and trade-offs

- **Postgres is the queue.** No Redis: runs survive restarts, a lease that is not renewed expires
  and another worker resumes the run, and the Serper cache makes the retry free. The cost is
  polling once a second, which is invisible next to Serper latency.
- **SQL, not an ORM.** Upserts with `ON CONFLICT`, trigram similarity and `SKIP LOCKED` read
  naturally in SQL. All queries are parameterised and sort fields are allowlisted.
- **Single writer per run.** Only the worker holding the lease may append events or finish the
  run. That makes event IDs commit-ordered per run, which is what SSE resumption needs.
- **Plan before spend.** The LLM proposes, deterministic code disposes: the critic can only remove
  terms, and the cap and the cost check are plain Python, not prompts.
- **Same-origin API.** The browser calls `/api` on the web origin and Next.js rewrites to the API,
  adding the token on the server. SSE works without CORS and the token never reaches the browser.
- **Demo mode is the default.** With no Serper key, the same code paths run against recorded,
  synthetic responses. The demo, the tests and the end-to-end suite exercise production code.

## Quality gates

- `ruff`, `mypy --strict`, `pytest` (with a real Postgres) on every PR.
- Planner evals: recorded agent outputs are replayed through the real pipeline and scored on term
  recall, off-target rate, duplicates and city coverage ([evals.md](evals.md)).
- Web: ESLint, Prettier, TypeScript strict, Vitest, and Playwright end-to-end tests against the
  full stack in demo mode.
- gitleaks on every push to `main` and every PR.
