"""`siteless api | worker | migrate`: the entry points of the service."""

import argparse
import asyncio
from collections.abc import Sequence

import structlog
import uvicorn
from psycopg import AsyncConnection

from siteless.api import create_app
from siteless.db.migrate import apply_migrations
from siteless.logging import configure_logging
from siteless.settings import Settings, get_settings
from siteless.worker import serve

log = structlog.get_logger(__name__)


def run_api(settings: Settings) -> None:
    uvicorn.run(
        create_app(settings), host=settings.api_host, port=settings.api_port, log_config=None
    )


def run_worker(settings: Settings) -> None:
    asyncio.run(serve(settings))


def run_migrate(settings: Settings) -> None:
    async def migrate() -> list[str]:
        async with await AsyncConnection.connect(settings.database_url, autocommit=True) as conn:
            return await apply_migrations(conn)

    log.info("migrations.applied", names=asyncio.run(migrate()))


COMMANDS = {
    "api": (run_api, "serve the HTTP API"),
    "worker": (run_worker, "execute queued runs"),
    "migrate": (run_migrate, "apply database migrations"),
}


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="siteless")
    commands = parser.add_subparsers(dest="command", required=True)
    for name, (_, help_text) in COMMANDS.items():
        commands.add_parser(name, help=help_text)
    args = parser.parse_args(argv)
    settings = get_settings()
    configure_logging(json=settings.log_json)
    COMMANDS[args.command][0](settings)
