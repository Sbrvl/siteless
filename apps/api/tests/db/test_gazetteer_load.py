import asyncio
import zipfile
from pathlib import Path

import httpx2
import pytest
from conftest import load_gazetteer
from psycopg import AsyncConnection

from siteless import cli
from siteless.db.pool import Conn
from siteless.gazetteer.load import load_folder
from siteless.gazetteer.pg import (
    LOADING_LOCK_ID,
    PgGazetteer,
    SourceFile,
    gazetteer_status,
    loaded_sources,
)
from siteless.settings import Settings

FIXTURES = Path(__file__).parents[1] / "fixtures" / "gazetteer"


def write_downloads(folder: Path) -> tuple[SourceFile, SourceFile, SourceFile]:
    with zipfile.ZipFile(folder / "cities15000.zip", "w") as zipped:
        zipped.write(FIXTURES / "cities15000.txt", "cities15000.txt")
    for name in ("countryInfo.txt", "admin1CodesASCII.txt"):
        (folder / name).write_bytes((FIXTURES / name).read_bytes())
    sources = (
        SourceFile("cities15000.zip", "1" * 64),
        SourceFile("countryInfo.txt", "2" * 64),
        SourceFile("admin1CodesASCII.txt", "3" * 64),
    )
    return sources


async def test_load_folder_loads_the_downloaded_files(conn: Conn, tmp_path: Path) -> None:
    sources = write_downloads(tmp_path)

    assert await load_folder(conn, tmp_path, sources) == (42, 16, 24)
    assert len(await loaded_sources(conn)) == 3
    assert [c.name for c in await PgGazetteer(conn).cities_named("lisboa")] == ["Lisbon"]


async def test_status_reads_missing_loading_and_loaded(conn: Conn, conninfo: str) -> None:
    assert await gazetteer_status(conn) == ("missing", 0)
    async with await AsyncConnection.connect(conninfo, autocommit=True) as loader:
        await loader.execute("SELECT pg_advisory_lock(%s)", (LOADING_LOCK_ID,))
        assert await gazetteer_status(conn) == ("loading", 0)
    await load_gazetteer(conn)
    assert await gazetteer_status(conn) == ("loaded", 42)


async def test_the_cli_reports_loading_from_download_to_commit(
    conn: Conn, conninfo: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[tuple[str, int]] = []

    async def status() -> tuple[str, int]:
        async with await AsyncConnection.connect(conninfo, autocommit=True) as other:
            return await gazetteer_status(other)

    def fetch(client: httpx2.Client, folder: Path) -> tuple[SourceFile, SourceFile, SourceFile]:
        seen.append(asyncio.run(status()))
        return write_downloads(folder)

    monkeypatch.setattr(cli, "fetch_geonames", fetch)
    await asyncio.to_thread(cli.run_gazetteer_load, Settings(database_url=conninfo), force=True)

    assert seen == [("loading", 0)]
    assert await gazetteer_status(conn) == ("loaded", 42)


@pytest.mark.parametrize(
    ("bad", "content"),
    [
        ("countryInfo.txt", b"CA\tCAN\t124\n"),
        ("admin1CodesASCII.txt", b"CA.10\tQu\xe9bec\tQuebec\t6115047\n"),
    ],
)
async def test_a_bad_file_exits_with_a_way_out_and_keeps_nothing_half_loaded(
    conn: Conn, conninfo: str, monkeypatch: pytest.MonkeyPatch, bad: str, content: bytes
) -> None:
    def fetch(client: httpx2.Client, folder: Path) -> tuple[SourceFile, SourceFile, SourceFile]:
        sources = write_downloads(folder)
        (folder / bad).write_bytes(content)
        return sources

    monkeypatch.setattr(cli, "fetch_geonames", fetch)
    settings = Settings(database_url=conninfo)
    with pytest.raises(SystemExit, match=rf"{bad}.*siteless gazetteer load --force"):
        await asyncio.to_thread(cli.run_gazetteer_load, settings, force=True)

    assert await gazetteer_status(conn) == ("missing", 0)
