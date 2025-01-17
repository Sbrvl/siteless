import zipfile
from pathlib import Path

from siteless.db.pool import Conn
from siteless.gazetteer.load import load_folder
from siteless.gazetteer.pg import PgGazetteer, SourceFile, loaded_sources

FIXTURES = Path(__file__).parents[1] / "fixtures" / "gazetteer"


async def test_load_folder_loads_the_downloaded_files(conn: Conn, tmp_path: Path) -> None:
    with zipfile.ZipFile(tmp_path / "cities15000.zip", "w") as zipped:
        zipped.write(FIXTURES / "cities15000.txt", "cities15000.txt")
    for name in ("countryInfo.txt", "admin1CodesASCII.txt"):
        (tmp_path / name).write_bytes((FIXTURES / name).read_bytes())
    sources = (
        SourceFile("cities15000.zip", "1" * 64),
        SourceFile("countryInfo.txt", "2" * 64),
        SourceFile("admin1CodesASCII.txt", "3" * 64),
    )

    assert await load_folder(conn, tmp_path, sources) == (33, 13, 20)
    assert len(await loaded_sources(conn)) == 3
    assert [c.name for c in await PgGazetteer(conn).cities_named("lisboa")] == ["Lisbon"]
