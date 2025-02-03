"""`siteless api | worker | migrate | mcp | gazetteer load`: the entry points of the service."""

import argparse
import asyncio
import tempfile
from collections.abc import Sequence
from pathlib import Path

import httpx2
import psycopg
import structlog
import uvicorn
from psycopg import AsyncConnection

from siteless.api import create_app
from siteless.db.migrate import apply_migrations
from siteless.gazetteer.geonames import GeoNamesFormatError
from siteless.gazetteer.load import GazetteerDownloadError, fetch_geonames, load_folder
from siteless.gazetteer.pg import LOADING_LOCK_ID, SourceFile, loaded_sources
from siteless.logging import configure_logging
from siteless.mcp_server import run_http, run_stdio
from siteless.settings import Settings, get_settings
from siteless.worker import serve

MCP_PORT = 8001
DOWNLOAD_TIMEOUT_S = 120.0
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


def run_gazetteer_load(settings: Settings, *, force: bool) -> None:
    """Download GeoNames and load it, once: a loaded gazetteer is kept unless force is set."""
    if not force and asyncio.run(_gazetteer_loaded(settings.database_url)):
        log.info("gazetteer.already_loaded", hint="pass --force to download it again")
        return
    with (
        psycopg.connect(settings.database_url, autocommit=True) as marker,
        tempfile.TemporaryDirectory(prefix="siteless-geonames-") as folder,
        httpx2.Client(timeout=DOWNLOAD_TIMEOUT_S, follow_redirects=True) as client,
    ):
        # Released when the connection closes, whatever happens.
        marker.execute("SELECT pg_advisory_lock(%s)", (LOADING_LOCK_ID,))
        try:
            sources = fetch_geonames(client, Path(folder))
            counts = asyncio.run(_load_gazetteer(settings.database_url, Path(folder), sources))
        except GazetteerDownloadError as exc:
            raise SystemExit(str(exc)) from exc
        except GeoNamesFormatError as exc:
            msg = (
                f"A GeoNames file is not in the documented format ({exc}); nothing was changed. "
                "Run `siteless gazetteer load --force` to download it again"
            )
            raise SystemExit(msg) from exc
    log.info("gazetteer.loaded", cities=counts[0], countries=counts[1], regions=counts[2])


async def _gazetteer_loaded(database_url: str) -> bool:
    async with await AsyncConnection.connect(database_url, autocommit=True) as conn:
        return bool(await loaded_sources(conn))


async def _load_gazetteer(
    database_url: str, folder: Path, sources: tuple[SourceFile, SourceFile, SourceFile]
) -> tuple[int, int, int]:
    async with await AsyncConnection.connect(database_url, autocommit=True) as conn:
        return await load_folder(conn, folder, sources)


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
    gazetteer = commands.add_parser("gazetteer", help="manage the GeoNames place gazetteer")
    actions = gazetteer.add_subparsers(dest="action", required=True)
    load = actions.add_parser("load", help="download GeoNames and load it (skipped once loaded)")
    load.add_argument("--force", action="store_true", help="download and load it again")
    args = parser.parse_args(argv)
    settings = get_settings()
    configure_logging(json=settings.log_json)
    if args.command == "mcp":
        run_mcp(settings, http=args.http, port=args.port)
    elif args.command == "gazetteer":
        run_gazetteer_load(settings, force=args.force)
    else:
        COMMANDS[args.command][0](settings)
