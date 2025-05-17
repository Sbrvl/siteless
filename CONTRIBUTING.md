# Contributing

Thanks for helping. Small, focused pull requests are the easiest to review.

## Before you start

- For anything larger than a bug fix, open an issue first so the approach can be agreed.
- Read [docs/decisions.md](docs/decisions.md). It records why the project is built the way it is,
  and a change that goes against a decision should say so and argue for it.

## Setup

```bash
make setup     # installs Python dependencies and the pre-commit hooks
make check     # ruff, ruff format, mypy --strict
make test      # pytest
```

The database tests need a Postgres with the `pg_trgm` extension. Point `TEST_DATABASE_URL` at it
(default `postgresql://localhost/siteless_test`; `make db` starts one in Docker). Each test runs in
its own schema, so the database can be shared. Postgres 17 or 18 both work.

No API keys are needed: without them siteless plans and searches for free, and `DEMO_MODE=true`
replays recorded sample data.

## Standards

- Tests come with the change, and they fail if the code is wrong. External APIs are never called
  in tests; use the recorded fixtures or a mock transport.
- Types everywhere (`mypy --strict`, TypeScript `strict`). No `print`, no silent `except`, no
  commented-out code, no TODO without a linked issue.
- Fixtures are synthetic: invented business names and `555` phone numbers, never real people.
- Changes to the planner prompts must keep the evals passing (`cd apps/api && uv run python evals/run_evals.py`).
  If you change what the evals measure, explain it in [docs/evals.md](docs/evals.md).
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).

## Pull requests

Describe why the change is needed, what it changes, and how you tested it. Add screenshots for
anything visible in the web app, in both light and dark mode.
