"""`siteless gazetteer load`: download the GeoNames files and load them into Postgres.

GeoNames regenerates its dumps every day and publishes no checksums, so a pinned hash would
break every install the next day. Instead each file is streamed to disk while its SHA-256 is
computed and recorded with the load, the zip's CRC-32 is checked as the cities are read, and
every row is parsed strictly; a bad file fails the load and leaves the previous one in place.
"""

import hashlib
import io
import zipfile
from collections.abc import Callable, Iterable, Iterator
from pathlib import Path

import httpx2

from siteless.db.pool import Conn
from siteless.gazetteer.geonames import (
    GeoNamesFormatError,
    parse_admin_regions,
    parse_cities,
    parse_countries,
)
from siteless.gazetteer.pg import SourceFile, replace_gazetteer
from siteless.gazetteer.store import ADMIN_REGIONS_FILE, CITIES_FILE, COUNTRIES_FILE

GEONAMES_DUMP_URL = "https://download.geonames.org/export/dump/"
CITIES_ARCHIVE = "cities15000.zip"


class GazetteerDownloadError(RuntimeError):
    """A GeoNames file could not be fetched or read; the message says what to check."""


def download(client: httpx2.Client, url: str, dest: Path) -> SourceFile:
    """Stream url to dest, hashing it on the way."""
    digest = hashlib.sha256()
    try:
        with client.stream("GET", url) as response:
            if response.status_code != httpx2.codes.OK:
                msg = f"GET {url} answered {response.status_code}; try again later"
                raise GazetteerDownloadError(msg)
            written = 0
            with dest.open("wb") as out:
                for chunk in response.iter_bytes():
                    digest.update(chunk)
                    written += out.write(chunk)
            # The text files carry no checksum: a connection dropped on a line boundary would
            # otherwise load fewer regions without a word. A compressed body is sized differently.
            expected = response.headers.get("Content-Length")
            encoded = response.headers.get("Content-Encoding", "identity") != "identity"
            if expected is not None and not encoded and int(expected) != written:
                msg = f"GET {url} was cut short: {written} of {expected} bytes; try again"
                raise GazetteerDownloadError(msg)
    except httpx2.HTTPError as exc:
        msg = f"Could not download {url} ({exc}); check the network connection"
        raise GazetteerDownloadError(msg) from exc
    return SourceFile(dest.name, digest.hexdigest())


def fetch_geonames(
    client: httpx2.Client, folder: Path, base_url: str = GEONAMES_DUMP_URL
) -> tuple[SourceFile, SourceFile, SourceFile]:
    """The cities archive, the country file and the admin1 file, saved in folder."""
    names = (CITIES_ARCHIVE, COUNTRIES_FILE, ADMIN_REGIONS_FILE)
    cities, countries, regions = (download(client, base_url + n, folder / n) for n in names)
    return cities, countries, regions


def archived_lines(archive: Path, member: str = CITIES_FILE) -> Iterator[str]:
    """Lines of one file in a zip archive; a CRC-32 mismatch raises when the file ends."""
    try:
        with zipfile.ZipFile(archive) as zipped, zipped.open(member) as raw:
            yield from io.TextIOWrapper(raw, encoding="utf-8")
    except (zipfile.BadZipFile, KeyError) as exc:
        msg = f"{archive.name} is not a readable GeoNames archive ({exc}); download it again"
        raise GazetteerDownloadError(msg) from exc


async def load_folder(
    conn: Conn, folder: Path, sources: tuple[SourceFile, SourceFile, SourceFile]
) -> tuple[int, int, int]:
    """Parse the downloaded files in folder and replace the gazetteer with them."""

    def parsed[T](name: str, parse: Callable[[Iterable[str]], Iterable[T]]) -> list[T]:
        try:
            if name == CITIES_FILE:
                return list(parse(archived_lines(folder / CITIES_ARCHIVE)))
            return list(parse((folder / name).read_text(encoding="utf-8").splitlines()))
        except (GeoNamesFormatError, UnicodeDecodeError) as exc:
            raise GeoNamesFormatError(f"{name}: {exc}") from exc

    return await replace_gazetteer(
        conn,
        cities=parsed(CITIES_FILE, parse_cities),
        countries=parsed(COUNTRIES_FILE, parse_countries),
        regions=parsed(ADMIN_REGIONS_FILE, parse_admin_regions),
        sources=sources,
    )
