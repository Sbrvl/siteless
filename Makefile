.PHONY: setup check test

setup:  ## Install dependencies and git hooks
	cd apps/api && uv sync
	uvx pre-commit install

check:  ## Lint, format check and type check
	cd apps/api && uv run ruff check . && uv run ruff format --check . && uv run mypy

test:  ## Run the test suite
	cd apps/api && uv run pytest
