"""Template pitches: free, deterministic, and built only from the place's facts (D23, D24).

The same facts always give the same pitch. Variants follow the facts: no website or only a
social page, where the place was found, how strong its reviews are, and whether its trade has a
search word in the language.
"""

from siteless.models import Presence
from siteless.pitch.facts import Channel, PitchFacts, PitchText
from siteless.pitch.wording import WORDINGS, Gap, Tier, Wording

# Reviews are praised only when there are enough of them and they are good; a weak or thin
# record is left out rather than spun.
MIN_PRAISED_RATING = 4.0
MIN_PRAISED_REVIEWS = 5
POPULAR_REVIEWS = 50


def template_pitch(facts: PitchFacts, channel: Channel, language: str) -> PitchText:
    """The template pitch in a supported language (see SUPPORTED_LANGUAGES)."""
    if facts.presence is Presence.HAS_SITE:
        msg = f"{facts.name} has its own website; pitches are for places without one"
        raise ValueError(msg)
    wording = WORDINGS[language]
    values = _values(facts, language)
    if channel == "email":
        return _email(facts, wording, values)
    return _call(facts, wording, values)


def tier(facts: PitchFacts) -> Tier | None:
    if (
        facts.rating is None
        or facts.rating < MIN_PRAISED_RATING
        or facts.review_count < MIN_PRAISED_REVIEWS
    ):
        return None
    return "popular" if facts.review_count >= POPULAR_REVIEWS else "rated"


def gap(facts: PitchFacts) -> Gap:
    if facts.presence is Presence.SOCIAL_ONLY:
        return "social" if facts.platform else "other"
    return "none_osm" if facts.source == "osm" else "none_serper"


def search_term(facts: PitchFacts, language: str) -> str | None:
    """The word people there type to find the trade, or None when the trade has none."""
    wording = WORDINGS[language]
    overrides = wording.term_overrides.get(facts.country, {})
    return overrides.get(facts.category) or wording.terms.get(facts.category)


# Cities whose name takes an article, which "in" contracts with: au Havre, alla Spezia, no Porto.
# French and Italian articles are read from the name in their own countries; Portuguese ones
# are not written in the name, so the common cases are listed.
_FRENCH_COUNTRIES = frozenset({"FR", "BE", "CH", "CA", "LU", "MC"})
_FRENCH_ARTICLES: tuple[tuple[str, str], ...] = (("Les ", "aux "), ("Le ", "au "))
_ITALIAN_COUNTRIES = frozenset({"IT", "CH", "SM"})
_ITALIAN_ARTICLES: tuple[tuple[str, str], ...] = (
    ("L'", "all'"),
    ("L\u2019", "all\u2019"),
    ("La ", "alla "),
    ("Il ", "al "),
    ("Lo ", "allo "),
    ("Le ", "alle "),
)
_PORTUGUESE_ARTICLES = {
    "Porto": "no",
    "Rio de Janeiro": "no",
    "Recife": "no",
    "Funchal": "no",
    "Crato": "no",
    "Guarda": "na",
    "Covilhã": "na",
    "Amadora": "na",
    "Figueira da Foz": "na",
}


def in_city(city: str, country: str, language: str) -> str:
    """ "In the city" in French, Italian or Portuguese, with the city's article where it has one."""
    if language == "pt":
        return f"{_PORTUGUESE_ARTICLES.get(city, 'em')} {city}"
    if language == "fr":
        articles, local, default = _FRENCH_ARTICLES, _FRENCH_COUNTRIES, "à "
    elif language == "it":
        articles, local, default = _ITALIAN_ARTICLES, _ITALIAN_COUNTRIES, "a "
    else:
        return city
    for article, contracted in articles if country in local else ():
        if city.startswith(article):
            return contracted + city.removeprefix(article)
    return default + city


def format_rating(rating: float, wording: Wording) -> str:
    return f"{rating:.1f}".replace(".", wording.decimal)


def format_count(count: int, wording: Wording) -> str:
    return f"{count:,}".replace(",", wording.thousands)


def _values(facts: PitchFacts, language: str) -> dict[str, str]:
    wording = WORDINGS[language]
    term = search_term(facts, language)
    opening, closing = wording.quotes
    return {
        "name": facts.name,
        "city": facts.city,
        "in_city": in_city(facts.city, facts.country, language),
        "rating": format_rating(facts.rating or 0.0, wording),
        "reviews": format_count(facts.review_count, wording),
        "platform": facts.platform or "",
        "search": f"{opening}{term} {facts.city}{closing}" if term else "",
    }


def _email(facts: PitchFacts, wording: Wording, values: dict[str, str]) -> PitchText:
    praise = tier(facts)
    introduction = [
        wording.found[facts.source],
        *([wording.praise[praise]] if praise else []),
        wording.gap[gap(facts)],
    ]
    if gap(facts) == "social":
        why = wording.why_social
    elif values["search"]:
        why = wording.why_search
    else:
        why = wording.why_generic
    paragraphs = [
        wording.greeting,
        " ".join(introduction),
        f"{why} {wording.offer}",
        wording.ask,
        wording.closing,
    ]
    return PitchText(
        subject=wording.subject.format_map(values),
        body="\n\n".join(paragraphs).format_map(values),
    )


def _call(facts: PitchFacts, wording: Wording, values: dict[str, str]) -> PitchText:
    missing = gap(facts)
    opener = " ".join(
        [
            wording.call_open[facts.source],
            wording.call_gap[missing],
            wording.call_offer,
            wording.call_ask,
        ]
    )
    praise = tier(facts)
    if praise:
        second = wording.point_praise[praise]
    elif values["search"]:
        second = wording.point_search
    else:
        second = wording.point_generic
    points = [wording.point_gap[missing], second, wording.point_ask]
    return PitchText(
        body=opener.format_map(values),
        talking_points=[point.format_map(values) for point in points],
    )
