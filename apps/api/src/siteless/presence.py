"""Decide whether a listed "website" is a site the business owns (decision D6)."""

import re
from urllib.parse import SplitResult, parse_qs, parse_qsl, urlencode, urlsplit, urlunsplit

from siteless.models import Presence, PresenceVerdict

_HOST = re.compile(r"[a-z0-9-]+(\.[a-z0-9-]+)+")
_SCHEME = re.compile(r"[a-z][a-z0-9+.-]*://", re.IGNORECASE)
_GOOGLE_HOST = re.compile(r"(www\.)?google(\.[a-z]{2,3}){1,2}")
_GOOGLE_MAPS_HOST = re.compile(r"maps\.google(\.[a-z]{2,3}){1,2}")
# Values people type in the website field to mean "no website".
_PLACEHOLDERS = frozenset({"n/a", "na", "none", "aucun", "-"})
_TRACKING_PARAMS = frozenset(
    {"fbclid", "gclid", "dclid", "msclkid", "yclid", "igshid", "mc_cid", "mc_eid", "y_source"}
)
_MAX_REDIRECT_HOPS = 3

# Each entry: how the signal describes the page, and the registrable domains it lives on.
# A host matches a domain when it equals it or is a subdomain of it, never on a bare substring.
_NOT_OWNED: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("a Facebook page", ("facebook.com", "fb.com", "fb.me")),
    ("an Instagram profile", ("instagram.com",)),
    ("a TikTok profile", ("tiktok.com",)),
    ("an X (Twitter) profile", ("x.com", "twitter.com")),
    ("a LinkedIn page", ("linkedin.com",)),
    ("a YouTube channel", ("youtube.com", "youtu.be")),
    ("a Pinterest page", ("pinterest.com", "pinterest.ca")),
    ("a Threads profile", ("threads.net", "threads.com")),
    ("a WhatsApp chat link", ("wa.me", "whatsapp.com")),
    ("a link-in-bio page", ("linktr.ee", "beacons.ai", "linkin.bio")),
    ("a Yelp listing", ("yelp.com", "yelp.ca")),
    ("a Pages Jaunes / Yellow Pages listing", ("pagesjaunes.ca", "yellowpages.ca")),
    ("a Tripadvisor listing", ("tripadvisor.com", "tripadvisor.ca")),
    ("a directory listing", ("homestars.com", "houzz.com", "houzz.ca", "bbb.org")),
    (
        "a free Google Business Profile page",
        ("business.site", "g.page", "business.google.com", "share.google"),
    ),
    ("a Google Maps listing", ("goo.gl",)),
    ("a free Google Sites page", ("sites.google.com",)),
    (
        "a free website-builder subdomain",
        (
            "wixsite.com",
            "square.site",
            "godaddysites.com",
            "weebly.com",
            "wordpress.com",
            "blogspot.com",
            "carrd.co",
            "mystrikingly.com",
            "jimdosite.com",
        ),
    ),
    (
        "a booking page",
        (
            "fresha.com",
            "booksy.com",
            "vagaro.com",
            "janeapp.com",
            "gorendezvous.com",
            "squareup.com",
            "setmore.com",
            "schedulicity.com",
            "calendly.com",
            "doctolib.fr",
            "opentable.com",
            "opentable.ca",
            "resy.com",
        ),
    ),
    ("a delivery app listing", ("ubereats.com", "doordash.com", "skipthedishes.com")),
)


def normalise_website(raw: str | None) -> str | None:
    """Return a canonical http(s) URL for a listed website, or None if there is no usable one.

    Unwraps Google and Facebook redirect links, adds a missing scheme, lowercases the host and
    drops tracking parameters, fragments and trailing slashes.
    """
    url = _parse(raw)
    for _ in range(_MAX_REDIRECT_HOPS):
        if url is None:
            return None
        target_params = _redirect_target_params(url)
        if not target_params:
            break
        query = parse_qs(url.query)
        url = _parse(next((query[name][0] for name in target_params if name in query), None))
    return None if url is None else _canonical(url)


def classify_presence(website: str | None) -> PresenceVerdict:
    """Label a business's web presence from its listed website, with the reason in plain words.

    A listed value that cannot be read still counts as a site: a wrong "none" would send a
    salesperson after a business that already has one.
    """
    listed = (website or "").strip()
    if listed.casefold() in _PLACEHOLDERS or not listed:
        return PresenceVerdict(
            label=Presence.NONE, signals=("No website is listed on the business profile.",)
        )
    url = normalise_website(listed)
    if url is None:
        return PresenceVerdict(
            label=Presence.HAS_SITE,
            signals=(
                f"A website is listed ({listed[:80]}) but could not be read, "
                "so it is treated as a site the business owns.",
            ),
        )
    host = urlsplit(url).hostname or ""
    description = _not_owned_description(host)
    if description is not None:
        return PresenceVerdict(
            label=Presence.SOCIAL_ONLY,
            signals=(
                f"The listed website ({host}) is {description}, not a site the business owns.",
            ),
        )
    return PresenceVerdict(
        label=Presence.HAS_SITE,
        signals=(f"The listed website ({host}) looks like a site the business owns.",),
    )


def _parse(raw: str | None) -> SplitResult | None:
    text = (raw or "").strip()
    if not text:
        return None
    if text.startswith("/url?"):
        text = "https://www.google.com" + text
    elif text.startswith("//"):
        text = "https:" + text
    elif not _SCHEME.match(text):
        text = "https://" + text
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        return None
    host = _ascii_host(parts.hostname or "")
    if parts.scheme.lower() not in {"http", "https"} or parts.username or not _HOST.fullmatch(host):
        return None
    netloc = host if port is None else f"{host}:{port}"
    return parts._replace(scheme=parts.scheme.lower(), netloc=netloc)


def _ascii_host(host: str) -> str:
    """IDNA-encode an internationalised host and drop one trailing dot; "" if it is not valid."""
    try:
        return host.removesuffix(".").encode("idna").decode("ascii")
    except UnicodeError:
        return ""


def _redirect_target_params(url: SplitResult) -> tuple[str, ...]:
    """Names of the query parameters holding the real destination, or () if not a redirect."""
    path = url.path.rstrip("/")
    if _GOOGLE_HOST.fullmatch(url.hostname or "") and path == "/url":
        return ("q", "url")
    if url.hostname in {"l.facebook.com", "lm.facebook.com"} and path == "/l.php":
        return ("u",)
    return ()


def _canonical(url: SplitResult) -> str:
    query = [
        (key, value)
        for key, value in parse_qsl(url.query, keep_blank_values=True)
        if not key.lower().startswith("utm_") and key.lower() not in _TRACKING_PARAMS
    ]
    return urlunsplit((url.scheme, url.netloc, url.path.rstrip("/"), urlencode(query), ""))


def _not_owned_description(host: str) -> str | None:
    for description, domains in _NOT_OWNED:
        if any(host == domain or host.endswith("." + domain) for domain in domains):
            return description
    if _GOOGLE_MAPS_HOST.fullmatch(host):
        return "a Google Maps listing"
    if _GOOGLE_HOST.fullmatch(host):
        return "a Google page"
    return None
