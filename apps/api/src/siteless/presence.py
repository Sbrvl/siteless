"""Decide whether a listed "website" is a site the business owns (decision D6)."""

import re
from urllib.parse import SplitResult, parse_qs, parse_qsl, urlencode, urlsplit, urlunsplit

from siteless.models import Presence, PresenceVerdict, SourceName

_HOST = re.compile(r"[a-z0-9-]+(\.[a-z0-9-]+)+")
_SCHEME = re.compile(r"[a-z][a-z0-9+.-]*://", re.IGNORECASE)
# The public suffix after a brand: a country domain (.de), .com, .net or .org, optionally after a
# known second-level label (.co.uk, .com.au, .ne.jp), so yelp.foo.com is not read as Yelp.
_BRAND_SUFFIX = r"(\.(com|co|net|org|ne|or))?\.([a-z]{2}|com|net|org)"
_GOOGLE_HOST = re.compile(rf"(www\.)?google{_BRAND_SUFFIX}")
_GOOGLE_MAPS_HOST = re.compile(rf"maps\.google{_BRAND_SUFFIX}")
# Values people type in the website field to mean "no website".
_PLACEHOLDERS = frozenset({"n/a", "na", "none", "aucun", "-"})
_TRACKING_PARAMS = frozenset(
    {"fbclid", "gclid", "dclid", "msclkid", "yclid", "igshid", "mc_cid", "mc_eid", "y_source"}
)
_MAX_REDIRECT_HOPS = 3
# OpenStreetMap's "no website" means none is tagged, weaker evidence than a Maps profile (D24).
_NO_SITE_SIGNALS: dict[SourceName, str] = {
    "serper": "No website is listed on the business profile.",
    "osm": "No website is tagged in OpenStreetMap.",
}

# Each entry: how the signal describes the page, and the registrable domains it lives on.
# A host matches a domain when it equals it or is a subdomain of it, never on a bare substring.
# "brand.*" stands for the brand under any country domain (yelp.de, yelp.co.uk, yelp.com.au).
_NOT_OWNED: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("a Facebook page", ("facebook.com", "fb.com", "fb.me")),
    ("an Instagram profile", ("instagram.com",)),
    ("a TikTok profile", ("tiktok.com",)),
    ("an X (Twitter) profile", ("x.com", "twitter.com")),
    ("a LinkedIn page", ("linkedin.com",)),
    ("a YouTube channel", ("youtube.com", "youtu.be")),
    ("a Pinterest page", ("pinterest.*",)),
    ("a Threads profile", ("threads.net", "threads.com")),
    ("a WhatsApp chat link", ("wa.me", "wa.link", "whatsapp.com")),
    ("a LINE official account", ("line.me", "lin.ee")),
    ("a VK page", ("vk.com", "vk.ru", "vk.me")),
    ("a Telegram channel", ("t.me", "telegram.me")),
    (
        "a Naver or Kakao page",
        ("blog.naver.com", "naver.me", "booking.naver.com", "smartstore.naver.com", "pf.kakao.com"),
    ),
    (
        "a link-in-bio page",
        ("linktr.ee", "beacons.ai", "linkin.bio", "taplink.cc", "lnk.bio", "bio.link"),
    ),
    ("a Yelp listing", ("yelp.*",)),
    (
        "a Yellow Pages listing",
        (
            "pagesjaunes.*",
            "yellowpages.*",
            "yell.com",
            "gelbeseiten.de",
            "paginasamarillas.*",
            "paginegialle.it",
            "goudengids.*",
            "seccionamarilla.com.mx",
        ),
    ),
    ("a Tripadvisor listing", ("tripadvisor.*",)),
    (
        "a directory listing",
        (
            "homestars.com",
            "houzz.*",
            "bbb.org",
            "justdial.com",
            "sulekha.com",
            "checkatrade.com",
            "truelocal.com.au",
            "hipages.com.au",
            "dasoertliche.de",
            "11880.com",
            "ekiten.jp",
            "tabelog.com",
        ),
    ),
    (
        "a free Google Business Profile page",
        ("business.site", "negocio.site", "g.page", "business.google.com", "share.google"),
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
            "jimdofree.com",
            "site123.me",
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
            "doctolib.*",
            "treatwell.*",
            "planity.com",
            "hotpepper.jp",
            "zocdoc.com",
            "practo.com",
            "opentable.*",
            "resy.com",
        ),
    ),
    (
        "a delivery app listing",
        (
            "ubereats.com",
            "doordash.com",
            "skipthedishes.com",
            "deliveroo.*",
            "just-eat.*",
            "justeat.*",
            "lieferando.*",
            "thuisbezorgd.nl",
            "takeaway.com",
            "pedidosya.*",
            "rappi.*",
            "ifood.com.br",
            "glovoapp.com",
            "wolt.com",
            "zomato.com",
            "swiggy.com",
        ),
    ),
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


def classify_presence(website: str | None, *, source: SourceName = "serper") -> PresenceVerdict:
    """Label a business's web presence from its listed website, with the reason in plain words.

    A listed value that cannot be read still counts as a site: a wrong "none" would send a
    salesperson after a business that already has one.
    """
    listed = (website or "").strip()
    if listed.casefold() in _PLACEHOLDERS or not listed:
        return PresenceVerdict(label=Presence.NONE, signals=(_NO_SITE_SIGNALS[source],))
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


def _on_domain(host: str, domain: str) -> bool:
    if domain.endswith(".*"):
        brand = re.escape(domain.removesuffix(".*"))
        return re.fullmatch(rf"(.+\.)?{brand}{_BRAND_SUFFIX}", host) is not None
    return host == domain or host.endswith("." + domain)


def _not_owned_description(host: str) -> str | None:
    for description, domains in _NOT_OWNED:
        if any(_on_domain(host, domain) for domain in domains):
            return description
    if _GOOGLE_MAPS_HOST.fullmatch(host):
        return "a Google Maps listing"
    if _GOOGLE_HOST.fullmatch(host):
        return "a Google page"
    return None
