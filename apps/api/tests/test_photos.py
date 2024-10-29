import asyncio
from collections.abc import Callable

import httpx2
import pytest

from siteless import photos
from siteless.photos import MAX_PHOTO_BYTES, download_photo, image_type, is_allowed_photo_url

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
URL = "https://lh3.googleusercontent.com/p/AF1Qsynthetic=w408-h306"


def client(
    handler: Callable[[httpx2.Request], object], *, follow_redirects: bool = False
) -> httpx2.AsyncClient:
    transport = httpx2.MockTransport(handler)  # type: ignore[arg-type]
    return httpx2.AsyncClient(transport=transport, follow_redirects=follow_redirects)


@pytest.mark.parametrize(
    "url",
    [
        URL,
        "https://lh5.ggpht.com/p/x",
        "https://encrypted-tbn0.gstatic.com/images?q=x",
        "https://LH3.GoogleUserContent.com/p/x",
    ],
)
def test_google_image_hosts_are_allowed(url: str) -> None:
    assert is_allowed_photo_url(url)


@pytest.mark.parametrize(
    "url",
    [
        "http://lh3.googleusercontent.com/p/x",
        "https://googleusercontent.com.attacker.example/p/x",
        "https://attacker.example/lh3.googleusercontent.com",
        "https://user@lh3.googleusercontent.com/p/x",
        "https://lh3.googleusercontent.com:8443/p/x",
        "https://lh3.googleusercontent.com:bad/p/x",
        "https://169.254.169.254/latest/meta-data",
        "file:///etc/passwd",
    ],
)
def test_other_urls_are_never_fetched(url: str) -> None:
    assert not is_allowed_photo_url(url)


@pytest.mark.parametrize(
    ("body", "kind"),
    [
        (JPEG, "image/jpeg"),
        (b"\x89PNG\r\n\x1a\n...", "image/png"),
        (b"GIF89a...", "image/gif"),
        (b"RIFF\x00\x00\x00\x00WEBPVP8 ", "image/webp"),
        (b"<svg onload=alert(1)>", None),
        (b"<html>", None),
        (b"", None),
    ],
)
def test_image_type_reads_the_bytes_not_the_label(body: bytes, kind: str | None) -> None:
    assert image_type(body) == kind


async def test_downloads_an_image() -> None:
    seen: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(str(request.url))
        return httpx2.Response(200, content=JPEG, headers={"content-type": "image/jpeg"})

    photo = await download_photo(client(handler), URL)

    assert photo is not None
    assert (photo.content_type, photo.body) == ("image/jpeg", JPEG)
    assert seen == [URL]


async def test_a_disallowed_host_is_not_contacted() -> None:
    def handler(_: httpx2.Request) -> httpx2.Response:
        raise AssertionError("contacted a host that is not allow-listed")

    assert await download_photo(client(handler), "https://attacker.example/a.jpg") is None


@pytest.mark.parametrize(
    "response",
    [
        httpx2.Response(404, content=JPEG, headers={"content-type": "image/jpeg"}),
        httpx2.Response(200, content=b"<html>", headers={"content-type": "text/html"}),
        httpx2.Response(200, content=b"<svg/>", headers={"content-type": "image/svg+xml"}),
        httpx2.Response(
            200, content=JPEG + b"\x00" * MAX_PHOTO_BYTES, headers={"content-type": "image/jpeg"}
        ),
    ],
)
async def test_a_bad_answer_is_no_photo(response: httpx2.Response) -> None:
    assert await download_photo(client(lambda _: response), URL) is None


async def test_a_network_failure_is_no_photo() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectTimeout("slow", request=request)

    assert await download_photo(client(handler), URL) is None


async def test_a_redirect_is_not_followed_even_by_a_client_that_follows_them() -> None:
    seen: list[str] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(str(request.url))
        if request.url.host == "attacker.example":
            return httpx2.Response(200, content=JPEG, headers={"content-type": "image/jpeg"})
        return httpx2.Response(302, headers={"location": "https://attacker.example/a.jpg"})

    assert await download_photo(client(handler, follow_redirects=True), URL) is None
    assert seen == [URL]


async def test_a_host_that_trickles_is_cut_off_by_the_overall_deadline(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(photos, "PHOTO_DEADLINE_SECONDS", 0.05)

    async def slow(_: httpx2.Request) -> httpx2.Response:
        await asyncio.sleep(5)
        return httpx2.Response(200, content=JPEG, headers={"content-type": "image/jpeg"})

    assert await asyncio.wait_for(download_photo(client(slow), URL), timeout=2) is None
