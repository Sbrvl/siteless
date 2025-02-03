import hashlib
import zipfile
from pathlib import Path

import httpx2
import pytest

from siteless.gazetteer.load import (
    GEONAMES_DUMP_URL,
    GazetteerDownloadError,
    archived_lines,
    download,
    fetch_geonames,
)
from siteless.gazetteer.pg import SourceFile

FIXTURES = Path(__file__).parent / "fixtures" / "gazetteer"


def client(handler: httpx2.MockTransport) -> httpx2.Client:
    return httpx2.Client(transport=handler)


def test_download_streams_the_file_and_returns_its_sha256(tmp_path: Path) -> None:
    body = b"geoname\trows\n" * 1000
    transport = httpx2.MockTransport(lambda request: httpx2.Response(200, content=body))

    source = download(client(transport), "https://example.test/cities15000.zip", tmp_path / "c.zip")

    assert source == SourceFile("c.zip", hashlib.sha256(body).hexdigest())
    assert (tmp_path / "c.zip").read_bytes() == body


def test_download_refuses_a_file_cut_short(tmp_path: Path) -> None:
    def cut(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(200, content=b"CA\tCAN\n", headers={"Content-Length": "4096"})

    with pytest.raises(GazetteerDownloadError, match=r"cut short: 7 of 4096 bytes"):
        download(client(httpx2.MockTransport(cut)), "https://example.test/c.txt", tmp_path / "c")


def test_download_refuses_an_error_status_with_the_url(tmp_path: Path) -> None:
    transport = httpx2.MockTransport(lambda request: httpx2.Response(503))

    with pytest.raises(GazetteerDownloadError, match=r"countryInfo\.txt answered 503"):
        download(client(transport), f"{GEONAMES_DUMP_URL}countryInfo.txt", tmp_path / "c.txt")


def test_download_explains_a_network_failure(tmp_path: Path) -> None:
    def refuse(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("connection refused", request=request)

    with pytest.raises(GazetteerDownloadError, match="check the network"):
        download(client(httpx2.MockTransport(refuse)), "https://example.test/x", tmp_path / "x")


def test_fetch_geonames_downloads_the_three_files(tmp_path: Path) -> None:
    requested: list[str] = []

    def serve(request: httpx2.Request) -> httpx2.Response:
        requested.append(request.url.path)
        return httpx2.Response(200, content=request.url.path.encode())

    sources = fetch_geonames(client(httpx2.MockTransport(serve)), tmp_path)

    assert requested == [
        "/export/dump/cities15000.zip",
        "/export/dump/countryInfo.txt",
        "/export/dump/admin1CodesASCII.txt",
    ]
    assert [s.name for s in sources] == [
        "cities15000.zip",
        "countryInfo.txt",
        "admin1CodesASCII.txt",
    ]


def test_archived_lines_reads_the_cities_file_inside_the_zip(tmp_path: Path) -> None:
    archive = tmp_path / "cities15000.zip"
    with zipfile.ZipFile(archive, "w") as zipped:
        zipped.write(FIXTURES / "cities15000.txt", "cities15000.txt")

    lines = list(archived_lines(archive))

    assert len(lines) == 42
    assert lines[0].startswith("101\tMontréal")


def test_archived_lines_refuses_something_that_is_not_a_zip(tmp_path: Path) -> None:
    page = tmp_path / "cities15000.zip"
    page.write_text("<html>Service unavailable</html>")

    with pytest.raises(GazetteerDownloadError, match="download it again"):
        list(archived_lines(page))


def test_archived_lines_refuses_a_corrupted_archive(tmp_path: Path) -> None:
    archive = tmp_path / "cities15000.zip"
    with zipfile.ZipFile(archive, "w") as zipped:
        zipped.writestr("cities15000.txt", "x" * 5000)
    data = bytearray(archive.read_bytes())
    data[100] ^= 0xFF
    archive.write_bytes(bytes(data))

    with pytest.raises(GazetteerDownloadError, match="not a readable GeoNames archive"):
        list(archived_lines(archive))
