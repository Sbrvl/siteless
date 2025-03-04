"""Plan a search without a language model: the gazetteer picks the place, the dictionary the terms.

The free default planner (decision D24). It returns the same SearchPlan as the model planner,
under the same rules (D17: at most 3 languages, the niche in English as niche_en; D4: the query
cap), and its coordinates come from GeoNames, so they need none of D18's checks. What it cannot
do: plan a trade the dictionary lacks in the local language (it then searches the typed term as
is), or read postal codes and addresses (set LLM_API_KEY for those).
"""

import re
import unicodedata

from siteless.gazetteer.geonames import CountryInfo, GeoCity, name_key
from siteless.gazetteer.resolve import (
    Resolved,
    region_code,
    resolve_area,
    resolve_where,
    search_radius_km,
)
from siteless.gazetteer.store import Gazetteer
from siteless.geo import distance_km
from siteless.models import Area
from siteless.planner import (
    MAX_LANGUAGES,
    City,
    SearchPlan,
    Term,
    Where,
    cap_plan,
    term_key,
)
from siteless.trades import LANGUAGES, dictionary_language, find_trade

# Languages a region searches in where its country's first language is not the whole story.
# Keys are GeoNames first-level divisions (country.admin1); the first language comes first.
REGION_LANGUAGES: dict[str, tuple[str, ...]] = {
    "CA.10": ("fr", "en"),  # Quebec
    "CA.04": ("en", "fr"),  # New Brunswick
    "ES.56": ("es", "ca"),  # Catalonia
    "ES.60": ("es", "ca"),  # Valencian Community
    "ES.07": ("es", "ca"),  # Balearic Islands
    "BE.BRU": ("fr", "nl"),
    "BE.WAL": ("fr",),
    "CH.GE": ("fr",),
    "CH.VD": ("fr",),
    "CH.NE": ("fr",),
    "CH.JU": ("fr",),
    "CH.FR": ("fr", "de"),
    "CH.VS": ("fr", "de"),
    "CH.BE": ("de", "fr"),
    "CH.TI": ("it",),
    "CH.GR": ("de", "it"),
}
# The scripts a city's local name is written in, for languages that do not use Latin letters.
# cities15000 lists alternate names without their language, so a script name is used only when
# its form shows the language; otherwise the GeoNames name is kept rather than guessed.
# Japanese addresses name a place with its suffix: 大阪市 (city), 世田谷区 (ward), 東京都.
_JAPANESE_SUFFIXES = ("市", "区", "町", "村", "都")
_JAPANESE_SCRIPTS = ("CJK", "HIRAGANA", "KATAKANA")
# The Arabic alphabet and its vowel marks, without the letters Persian, Urdu or Kurdish add.
_ARABIC = re.compile("[\u0621-\u063a\u0641-\u064a\u064b-\u0652]+")
_ARABIC_MARKS = re.compile("[\u064b-\u0652]")
_ARABIC_ARTICLE = "ال"


def plan_languages(country: CountryInfo, admin1: str | None) -> list[str]:
    """The languages a place searches in that the dictionary has; English when it has none."""
    listed = REGION_LANGUAGES.get(f"{country.code}.{admin1}")
    if listed is None:
        known = [dictionary_language(code) for code in country.languages]
        listed = tuple(code for code in known if code in LANGUAGES)[:1]
    return list(listed[:MAX_LANGUAGES]) or ["en"]


def plan_terms(niche: str, languages: list[str]) -> tuple[list[Term], str]:
    """The search terms in each language, and the niche in English (niche_en).

    A niche the dictionary does not know exactly is searched as typed too, first.
    """
    match = find_trade(niche)
    typed = (
        []
        if match is not None and match.exact
        else [Term(text=niche.strip(), language=languages[0])]
    )
    known = (
        [Term(text=text, language=lang) for lang in languages for text in match.trade.terms[lang]]
        if match is not None
        else []
    )
    seen: set[str] = set()
    terms = []
    for term in [*typed, *known]:
        key = term_key(term.text)
        if key and key not in seen:
            seen.add(key)
            terms.append(term)
    return terms, match.trade.name if match is not None else niche.strip()


def local_name(city: GeoCity, language: str) -> str:
    """The city's name as written in Japanese (大阪市) or Arabic (الرياض) when its form shows
    the language, or its GeoNames name."""
    if language == "ja":
        return _japanese_name(city) or city.name
    if language == "ar":
        return _arabic_name(city) or city.name
    return city.name


def _japanese_name(city: GeoCity) -> str | None:
    """A suffixed name whose stem is listed on its own: 横浜市 (横浜 listed), not 横滨市."""
    names = set(city.alternate_names)
    for suffix in _JAPANESE_SUFFIXES:
        found = {
            name
            for name in names
            if name.endswith(suffix)
            and name.removesuffix(suffix) in names
            and _written_in(name, _JAPANESE_SCRIPTS)
        }
        if len(found) == 1:
            return found.pop()
    return None


def _arabic_name(city: GeoCity) -> str | None:
    """The one Arabic spelling with the article (الرياض, القاهرة); none when unsure, since a lone
    spelling may be Uyghur or Pashto written in the same letters."""
    spellings = {
        _ARABIC_MARKS.sub("", name)
        for name in city.alternate_names
        if all(_ARABIC.fullmatch(word) for word in name.split())
    }
    with_article = {name for name in spellings if name.startswith(_ARABIC_ARTICLE)}
    return with_article.pop() if len(with_article) == 1 else None


def _written_in(name: str, scripts: tuple[str, ...]) -> bool:
    letters = [char for char in name if char.isalpha()]
    return bool(letters) and all(unicodedata.name(char, "").startswith(scripts) for char in letters)


async def locate_cities(plan: SearchPlan, gazetteer: Gazetteer) -> SearchPlan:
    """Give the cities a model left without coordinates the gazetteer's centre and search radius,
    so OpenStreetMap can search them (D18); a city the gazetteer cannot pin down stays unplaced."""
    cities = [
        city if city.lat is not None else await _placed(city, plan.country, gazetteer)
        for city in plan.cities
    ]
    return plan.model_copy(update={"cities": cities})


async def _placed(city: City, country: str, gazetteer: Gazetteer) -> City:
    named = await gazetteer.cities_named(name_key(city.name))
    candidates = [found for found in named if found.country == country]
    if city.region:
        # The region as local addresses write it (QC), its GeoNames code, or its name (Quebec);
        # a region that fits none of the cities leaves the city unplaced rather than overruled.
        key = name_key(city.region)
        names = {
            (region.country, region.code)
            for region in await gazetteer.admin_regions()
            if key in {name_key(region.name), name_key(region.ascii_name)}
        }
        candidates = [
            found
            for found in candidates
            if city.region in {region_code(found), found.admin1}
            or (found.country, found.admin1) in names
        ]
    if len(candidates) != 1:
        return city
    found = candidates[0]
    update = {"lat": found.lat, "lng": found.lng, "radius_km": search_radius_km(found.population)}
    return city.model_copy(update=update)


class DeterministicPlanner:
    """The planner without a model, over a gazetteer (Postgres in the app, memory in evals)."""

    def __init__(self, gazetteer: Gazetteer) -> None:
        self._gazetteer = gazetteer

    async def plan(self, niche: str, where: Where, *, max_queries: int) -> SearchPlan:
        """Plan a search of a typed region or a map area; may raise PlanningError."""
        if isinstance(where, Area):
            place = await resolve_area((where.lat, where.lng), where.radius_km, self._gazetteer)
        else:
            place = await resolve_where(where, self._gazetteer)
        languages = plan_languages(place.country, place.admin1)
        terms, niche_en = plan_terms(niche, languages)
        cities = _cities(place, languages[0], where)
        plan = SearchPlan(
            niche=niche,
            niche_en=niche_en,
            region=cities[0].name if isinstance(where, Area) else where,
            country=place.country.code,
            sub_niches=terms,
            cities=cities,
            dropped=[],
            area=where if isinstance(where, Area) else None,
        )
        return cap_plan(plan, max_queries)


def _cities(place: Resolved, language: str, where: Where) -> list[City]:
    if isinstance(where, Area):
        # The area is the plan's one city, named after the largest town in it (D22), or after
        # the nearest one when no town of 15,000 people is inside.
        town = place.cities[0]
        name, region = local_name(town, language), region_code(town)
        if distance_km((where.lat, where.lng), (town.lat, town.lng)) > where.radius_km:
            name = f"Near {name}"
        return [
            City(name=name, region=region, lat=where.lat, lng=where.lng, radius_km=where.radius_km)
        ]
    return [
        City(
            name=local_name(city, language),
            region=region_code(city),
            lat=city.lat,
            lng=city.lng,
            radius_km=search_radius_km(city.population),
        )
        for city in place.cities
    ]
