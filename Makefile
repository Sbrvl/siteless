.PHONY: setup check test db dev

setup:  ## Install dependencies and git hooks
	cd apps/api && uv sync
	uvx pre-commit install

check:  ## Lint, format check and type check
	cd apps/api && uv run ruff check . && uv run ruff format --check . && uv run mypy

test:  ## Run the test suite
	cd apps/api && uv run pytest

# Loads .env from the repository root, if present, for the commands below.
ENV = set -a; [ ! -f .env ] || . ./.env; set +a

db:  ## Start a local Postgres 18 in Docker on port 5432 (matches DATABASE_URL in .env.example)
	docker start siteless-postgres 2>/dev/null || docker run -d --name siteless-postgres \
		-e POSTGRES_USER=siteless -e POSTGRES_PASSWORD=siteless -e POSTGRES_DB=siteless \
		-p 127.0.0.1:5432:5432 postgres:18

dev:  ## Migrate, then run the API, the worker (and the web app, if present) until Ctrl-C
	@$(ENV); cd apps/api && uv run siteless migrate
	@$(ENV); trap 'kill 0' INT TERM EXIT; \
		(cd apps/api && uv run siteless api) & \
		(cd apps/api && uv run siteless worker) & \
		if [ -d apps/web ]; then (cd apps/web && npm run dev) & fi; \
		wait
