"""Turn a niche and a place into a capped search plan: a planner agent proposes, a critic prunes.

The place is a region typed by name, or an area on the map (a circle, decision D22).

The plan is validated and capped here, before any paid search runs (decision D4).
"""

import json
import math
import re
import statistics
import unicodedata
from pathlib import Path

from agents import Agent, Model, OpenAIChatCompletionsModel, RunConfig, Runner
from agents.exceptions import AgentsException
from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, Field

from siteless.countries import country_code
from siteless.geo import distance_km
from siteless.models import Area, Country, SearchQuery
from siteless.settings import Settings

PLANS_DIR = Path(__file__).resolve().parents[2] / "fixtures" / "plans"
MAX_LANGUAGES = 3
MIN_RADIUS_KM, MAX_RADIUS_KM = 1.0, 50.0
# A city farther than this from the plan's middle, and 3x farther than its typical city, is
# misplaced (decision D18).
OUTLIER_MIN_KM = 150.0
OUTLIER_FACTOR = 3.0
_NO_COORDINATES = {"lat": None, "lng": None, "radius_km": None}
_LANGUAGE_CODE = re.compile(r"[a-z]{2,3}")
# Demo mode answers an area near a recorded plan's city: within this distance of its centre.
DEMO_AREA_REACH_KM = 30.0

type Where = str | Area

PLANNER_INSTRUCTIONS = """\
You plan Google Maps searches that find local businesses of one kind, anywhere in the world.
Given a niche and a region (a city, area or country, written in any language), return:

country: the ISO 3166-1 alpha-2 code of the country the region is in, such as CA, GB, DE, JP
or BR. A well-known place keeps the country most people mean ("Paris" is FR), and a region that
names its state or country goes there ("Paris, Texas" is US). If the name fits places in several
countries and none is clearly the one meant, such as "Springfield", return an empty country: the
user is then asked which one.

niche_en: the niche in English, in the everyday name of the trade, such as plumber for
"Klempner", bakery for "panadería" or snow removal for "déneigement".

sub_niches: 4 to 8 search terms that customers in that region really type into Google Maps to
find this kind of business, each with the BCP-47 primary language code it is written in (such as
en, fr, es, pt, de or ja). Write them in the language people there search in, with their local
words and script: Quebec French in Quebec ("plombier", "déneigement"), Brazilian Portuguese in
Brazil, Japanese in Japan. Add a second or third language only where a large share of local
searches use it, such as English and French in Montreal or Catalan and Spanish in Barcelona;
never more than 3 languages. Include the niche itself, its main specialities and the trade names
locals use.

cities: the municipalities, boroughs or towns that together cover the region, most populous
first, named as locals write them. Give each its region: the state, province or prefecture as
written in local addresses, as a short code where one is standard (such as QC, NSW or TX),
otherwise its name; leave it empty for a city that is its own region. Give each its lat and lng:
the latitude and longitude of its centre in decimal degrees, and radius_km: the radius in
kilometres, from 1 to 50, of a circle around that centre that covers its built-up area.

When the request gives an area instead of a region (a centre lat and lng and a radius_km, a
circle the user drew or the part of the map they are looking at), plan for that circle: return
the country the centre is in (an empty country if it is at sea or you cannot tell), the languages
people search in there, and exactly one city: the area itself, named the way locals name that
part of the map, such as a district, ward, suburb or town ("Kreuzberg", "Setagaya", "Byron
Bay"), with its region as above. Its lat, lng and radius_km are the request's.

Never include brands, chains, store names, other trades, or categories so broad that they mostly
return other kinds of businesses.
"""

CRITIC_INSTRUCTIONS = """\
You review the search terms of a draft plan for finding local businesses of one kind.
Remove:
- duplicates and near-duplicates: singular and plural, word order, spelling or accent variants
  of a term already kept. A term and its translation into another language of the plan are not
  duplicates; keep both.
- off-target terms: brands, chains or store names (such as "Walmart" for a solar installer),
  other trades (such as "plumber" for a kitchen remodeler), and categories so broad that they
  mostly return other kinds of businesses.

Return kept: the terms you keep, with their text and language unchanged, in the draft's order.
Return dropped: each removed term with a one-sentence reason.
Keep every term that is on target and distinct.
"""


# Agent output types carry no string or array constraints: OpenAI-compatible providers and
# fine-tuned models reject some JSON Schema keywords in strict mode, so blanks are dropped after
# parsing instead (see _kept_terms and _usable_cities).
class Term(BaseModel):
    text: str
    language: str = Field(description="BCP-47 primary language code, e.g. en, fr, pt, ja")


class City(BaseModel):
    name: str
    region: str = Field(description="State, province or prefecture, e.g. QC; empty if none")
    # Empty in plans stored before they existed, and when the planner's answer failed the checks.
    lat: float | None = Field(default=None, description="Latitude of the centre, e.g. 45.50")
    lng: float | None = Field(default=None, description="Longitude of the centre, e.g. -73.57")
    radius_km: float | None = Field(
        default=None, description="Radius in km of the area the city's searches cover, 1 to 50"
    )


class Dropped(BaseModel):
    text: str
    reason: str


class TokenUsage(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0


class SearchPlan(BaseModel):
    niche: str
    # Empty in plans stored before it existed; the category then falls back to the niche.
    niche_en: str = Field(default="", description="The niche in English, to match categories")
    region: str = Field(description="The place as the user typed it")
    country: Country = Field(description="ISO 3166-1 alpha-2 code the planner resolved it to")
    sub_niches: list[Term]
    cities: list[City]
    dropped: list[Dropped]
    usage: TokenUsage = Field(default_factory=TokenUsage, description="LLM tokens spent planning")
    area: Area | None = Field(
        default=None,
        description="Set for a plan of an area on the map: its one city is the area, and its "
        "queries search around the circle instead of by name",
    )

    def queries(self) -> list[SearchQuery]:
        return [
            SearchQuery(
                term=term.text,
                city=city.name,
                region=city.region,
                country=self.country,
                language=term.language,
                area=self.area,
            )
            for term in self.sub_niches
            for city in self.cities
        ]


class PlannerDraft(BaseModel):
    country: str = Field(description="ISO 3166-1 alpha-2 code, e.g. CA")
    niche_en: str = Field(description="The niche in English, e.g. plumber for Klempner")
    sub_niches: list[Term]
    cities: list[City]


class CriticVerdict(BaseModel):
    kept: list[Term]
    dropped: list[Dropped]


class PlanningError(RuntimeError):
    """The plan could not be made; the message says what to change."""


async def plan_search(niche: str, where: Where, *, settings: Settings) -> SearchPlan:
    """Plan a search of a named region or a map area with the configured LLM, or replay a
    recorded plan in demo mode."""
    if settings.demo_mode:
        recorded = (
            recorded_area_plan(niche, where)
            if isinstance(where, Area)
            else recorded_plan(niche, where)
        )
        return cap_plan(recorded, settings.run_max_queries)
    if settings.llm_api_key is None:
        # A live run never guesses a plan (decision D13).
        msg = (
            "Runs are live (SERPER_API_KEY or PLACE_SOURCE is set) and need a planning model: "
            "set LLM_API_KEY (and LLM_BASE_URL and LLM_MODEL for a provider other than OpenAI), "
            "or unset SERPER_API_KEY and PLACE_SOURCE to use demo mode."
        )
        raise PlanningError(msg)
    return await plan_with_model(
        niche, where, model=build_model(settings), max_queries=settings.run_max_queries
    )


def build_model(settings: Settings) -> Model:
    """Any OpenAI-compatible chat completions endpoint that supports structured outputs."""
    if settings.llm_api_key is None:
        msg = "LLM_API_KEY is not set; set it to plan searches with a model"
        raise PlanningError(msg)
    client = AsyncOpenAI(
        base_url=settings.llm_base_url, api_key=settings.llm_api_key.get_secret_value()
    )
    return OpenAIChatCompletionsModel(model=settings.llm_model, openai_client=client)


async def plan_with_model(
    niche: str, where: Where, *, model: Model, max_queries: int
) -> SearchPlan:
    draft, verdict, usage = await run_agents(niche, where, model=model)
    terms, off_language = _within_languages(_kept_terms(draft.sub_niches, verdict.kept))
    if isinstance(where, Area):
        cities = [_area_city(draft.cities, where)]
        region, country = cities[0].name, _area_country(draft.country, where)
    else:
        cities, region, country = (
            _usable_cities(draft.cities),
            where,
            _country(draft.country, where),
        )
    plan = SearchPlan(
        niche=niche,
        niche_en=draft.niche_en.strip(),
        region=region,
        country=country,
        sub_niches=terms,
        cities=cities,
        dropped=[*verdict.dropped, *off_language],
        usage=usage,
        area=where if isinstance(where, Area) else None,
    )
    if not plan.sub_niches or not plan.cities:
        msg = f"The planner found no usable search terms or cities for {niche!r} in {region!r}"
        raise PlanningError(msg)
    return cap_plan(plan, max_queries)


def _request(niche: str, where: Where) -> dict[str, object]:
    if isinstance(where, Area):
        return {"niche": niche, "area": where.model_dump()}
    return {"niche": niche, "region": where}


async def run_agents(
    niche: str, where: Where, *, model: Model
) -> tuple[PlannerDraft, CriticVerdict, TokenUsage]:
    """The planner's raw draft, the critic's raw verdict on it, and the tokens both spent."""
    # Traces would carry search terms to a third party; export stays off (decision D5).
    run_config = RunConfig(model=model, tracing_disabled=True)
    planner = Agent(name="planner", instructions=PLANNER_INSTRUCTIONS, output_type=PlannerDraft)
    critic = Agent(name="critic", instructions=CRITIC_INSTRUCTIONS, output_type=CriticVerdict)
    request = json.dumps(_request(niche, where), ensure_ascii=False)
    try:
        draft_run = await Runner.run(planner, request, run_config=run_config)
        draft = draft_run.final_output_as(PlannerDraft, raise_if_incorrect_type=True)
        review = json.dumps(
            {**_request(niche, where), "terms": draft.model_dump()["sub_niches"]},
            ensure_ascii=False,
        )
        verdict_run = await Runner.run(critic, review, run_config=run_config)
        verdict = verdict_run.final_output_as(CriticVerdict, raise_if_incorrect_type=True)
    except (AgentsException, OpenAIError) as exc:
        msg = (
            f"The planning model failed ({exc}). Check LLM_BASE_URL, LLM_MODEL and LLM_API_KEY, "
            "and that the model supports structured outputs."
        )
        raise PlanningError(msg) from exc
    runs = (draft_run.context_wrapper.usage, verdict_run.context_wrapper.usage)
    usage = TokenUsage(
        input_tokens=sum(u.input_tokens for u in runs),
        output_tokens=sum(u.output_tokens for u in runs),
    )
    return draft, verdict, usage


def _kept_terms(proposed: list[Term], kept: list[Term]) -> list[Term]:
    """The planner's terms the critic kept, in the planner's order and language, once each.

    The critic only decides membership: it cannot add, reword or reorder terms.
    """
    kept_keys = {term_key(term.text) for term in kept}
    seen: set[str] = set()
    result = []
    for term in proposed:
        key = term_key(term.text)
        if key and key in kept_keys and key not in seen:
            seen.add(key)
            result.append(Term(text=term.text.strip(), language=term.language))
    return result


def _country(code: str, region: str) -> str:
    """The planner's country as an ISO 3166-1 alpha-2 code, or a clear refusal."""
    country = country_code(code)
    if country is None and not code.strip():
        msg = (
            f"{region!r} could be in more than one country; add the country to the region, "
            "e.g. 'Springfield, USA'"
        )
        raise PlanningError(msg)
    if country is None:
        msg = (
            f"The planner could not tell which country {region!r} is in (it answered "
            f"{code!r}); add the country to the region, e.g. 'Springfield, USA'"
        )
        raise PlanningError(msg)
    return country


def _area_country(code: str, area: Area) -> str:
    """The country of an area's centre, or a refusal that says how to fix the area."""
    country = country_code(code)
    if country is None:
        msg = (
            f"The planner could not tell which country the area around {area.lat:.4f}, "
            f"{area.lng:.4f} is in (it answered {code!r}); move the area over land, or search "
            "by place name"
        )
        raise PlanningError(msg)
    return country


def _area_city(cities: list[City], area: Area) -> City:
    """The area as the plan's one city: the planner's name for it, the request's circle."""
    named = next((city for city in cities if city.name.strip()), None)
    # A model that names nothing still gets a plan; the area is then named by its centre.
    name = named.name.strip() if named else f"Area around {area.lat:.3f}, {area.lng:.3f}"
    region = _region(named.region) if named else ""
    return City(name=name, region=region, lat=area.lat, lng=area.lng, radius_km=area.radius_km)


def _within_languages(terms: list[Term]) -> tuple[list[Term], list[Dropped]]:
    """Terms with a readable language code, in at most MAX_LANGUAGES languages (first seen win)."""
    kept: list[Term] = []
    dropped: list[Dropped] = []
    languages: list[str] = []
    for term in terms:
        language = term.language.strip().lower().replace("_", "-").split("-")[0]
        if not _LANGUAGE_CODE.fullmatch(language):
            reason = f"{term.language!r} is not a language code such as en or fr"
            dropped.append(Dropped(text=term.text, reason=reason))
        elif language not in languages and len(languages) == MAX_LANGUAGES:
            reason = f"a plan searches in at most {MAX_LANGUAGES} languages"
            dropped.append(Dropped(text=term.text, reason=reason))
        else:
            if language not in languages:
                languages.append(language)
            kept.append(Term(text=term.text, language=language))
    return kept, dropped


def _usable_cities(cities: list[City]) -> list[City]:
    """Drop cities with a blank name, and tidy the rest; a region may be empty."""
    usable = [
        _located(
            city.model_copy(update={"name": city.name.strip(), "region": _region(city.region)})
        )
        for city in cities
        if city.name.strip()
    ]
    return _without_outliers(usable)


def _located(city: City) -> City:
    """Keep coordinates only when complete and on the globe, with the radius bounded."""
    lat, lng, radius = city.lat, city.lng, city.radius_km
    if lat is None or lng is None or radius is None or not math.isfinite(radius):
        return city.model_copy(update=_NO_COORDINATES)
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return city.model_copy(update=_NO_COORDINATES)
    return city.model_copy(update={"radius_km": min(max(radius, MIN_RADIUS_KM), MAX_RADIUS_KM)})


def _without_outliers(cities: list[City]) -> list[City]:
    """Clear the coordinates of a city placed far from the plan's other cities.

    The median point needs 3 located cities: with 2, neither can be told to be the wrong one.
    """
    points = [(c.lat, c.lng) for c in cities if c.lat is not None and c.lng is not None]
    if len(points) < 3:
        return cities
    # shortcut: a plain median of longitudes breaks across the antimeridian (Fiji), which no
    # plan has needed yet; use a circular mean if one does.
    middle = (statistics.median(p[0] for p in points), statistics.median(p[1] for p in points))
    typical = statistics.median(distance_km(p, middle) for p in points)
    limit = max(OUTLIER_MIN_KM, OUTLIER_FACTOR * typical)
    return [
        city.model_copy(update=_NO_COORDINATES)
        if city.lat is not None
        and city.lng is not None
        and distance_km((city.lat, city.lng), middle) > limit
        else city
        for city in cities
    ]


def _region(text: str) -> str:
    # Short codes are upper case (qc -> QC); names keep their spelling (Brandenburg, 大阪府).
    region = text.strip()
    return region.upper() if len(region) <= 3 and region.isascii() else region


def cap_plan(plan: SearchPlan, max_queries: int) -> SearchPlan:
    """Trim the tail of the longer list until terms x cities fits the cap."""
    terms, cities = list(plan.sub_niches), list(plan.cities)
    dropped = list(plan.dropped)
    reason = f"over the cap of {max_queries} queries per run"
    while len(terms) * len(cities) > max_queries and (len(terms) > 1 or len(cities) > 1):
        if len(cities) >= len(terms):
            dropped.append(Dropped(text=cities.pop().name, reason=reason))
        else:
            dropped.append(Dropped(text=terms.pop().text, reason=reason))
    return plan.model_copy(update={"sub_niches": terms, "cities": cities, "dropped": dropped})


def _recorded_plans() -> list[SearchPlan]:
    return [
        SearchPlan.model_validate_json(path.read_text(encoding="utf-8"))
        for path in sorted(PLANS_DIR.glob("*.json"))
    ]


def recorded_searches() -> list[tuple[str, str]]:
    """The (niche, region) pairs demo mode has recorded plans for, as a person types them."""
    return [(plan.niche, plan.region) for plan in _recorded_plans()]


def _demo_refusal(niche: str, where: str) -> PlanningError:
    known = ", ".join(f"{known_niche} in {place}" for known_niche, place in recorded_searches())
    msg = (
        f"Demo mode has no recorded plan for {niche!r} in {where}. "
        f"Try one of: {known}. Set LLM_API_KEY and SERPER_API_KEY to plan new searches."
    )
    return PlanningError(msg)


def recorded_area_plan(niche: str, area: Area) -> SearchPlan:
    """The recorded plan of this niche with a city near the area, cut to the area's cities.

    Recorded searches are by city name, so the demo plan keeps searching the recorded cities
    whose centres are inside the area, or the nearest one when none is.
    """
    centre = (area.lat, area.lng)
    located = [
        (distance_km(centre, (city.lat, city.lng)), city, plan)
        for plan in _recorded_plans()
        if term_key(plan.niche) == term_key(niche)
        for city in plan.cities
        if city.lat is not None and city.lng is not None
    ]
    near = [entry for entry in located if entry[0] <= DEMO_AREA_REACH_KM]
    if not near:
        raise _demo_refusal(niche, f"the area around {area.lat:.4f}, {area.lng:.4f}")
    _, nearest, plan = min(near, key=lambda entry: entry[0])
    inside = [city for km, city, of in located if of is plan and km <= area.radius_km]
    cities = inside or [nearest]
    reason = "outside the searched area"
    outside = [Dropped(text=city.name, reason=reason) for city in plan.cities if city not in cities]
    region = ", ".join(city.name for city in cities)
    return plan.model_copy(
        update={"region": region, "cities": cities, "dropped": [*plan.dropped, *outside]}
    )


def recorded_plan(niche: str, region: str) -> SearchPlan:
    path = PLANS_DIR / f"{_slug(niche)}--{_slug(region)}.json"
    if not path.is_file():
        raise _demo_refusal(niche, repr(region))
    return SearchPlan.model_validate_json(path.read_text(encoding="utf-8"))


def term_key(text: str) -> str:
    """Compare terms ignoring case, accents and extra spaces."""
    stripped = unicodedata.normalize("NFKD", text.casefold())
    return " ".join("".join(c for c in stripped if not unicodedata.combining(c)).split())


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", term_key(text)).strip("-")
