"""`siteless api | worker | migrate | mcp`: the entry points of the service."""

import argparse
import asyncio
from collections.abc import Sequence

import structlog
import uvicorn
from psycopg import AsyncConnection

from siteless.api import create_app
from siteless.db.migrate import apply_migrations
from siteless.logging import configure_logging
from siteless.mcp_server import run_http, run_stdio
from siteless.settings import Settings, get_settings
from siteless.worker import serve

MCP_PORT = 8001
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


def run_mcp(settings: Settings, *, http: bool, port: int) -> None:
    if http:
        run_http(settings, port=port)
    else:
        run_stdio(settings)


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
    mcp = commands.add_parser("mcp", help="serve the MCP tools over stdio (or HTTP with --http)")
    mcp.add_argument("--http", action="store_true", help="Streamable HTTP at /mcp; needs API_TOKEN")
    mcp.add_argument("--port", type=int, default=MCP_PORT, help=f"HTTP port (default {MCP_PORT})")
    args = parser.parse_args(argv)
    settings = get_settings()
    configure_logging(json=settings.log_json)
    if args.command == "mcp":
        run_mcp(settings, http=args.http, port=args.port)
    else:
        COMMANDS[args.command][0](settings)
