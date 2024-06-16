"""Turn a niche and a region into a capped search plan: a planner agent proposes, a critic prunes.

The plan is validated and capped here, before any paid search runs (decision D4).
"""

import json
import re
import unicodedata
from pathlib import Path

from agents import Agent, Model, OpenAIChatCompletionsModel, RunConfig, Runner
from agents.exceptions import AgentsException
from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, Field

from siteless.models import Language, SearchQuery
from siteless.settings import Settings

PLANS_DIR = Path(__file__).resolve().parents[2] / "fixtures" / "plans"

PLANNER_INSTRUCTIONS = """\
You plan Google Maps searches that find local businesses of one kind in Canada.
Given a niche and a region, return:

sub_niches: 4 to 8 search terms that customers in that region really type into Google Maps to
find this kind of business. Include the niche itself, its main specialities and the trade names
locals use. In Quebec, and wherever French is widely spoken, give terms both in English
(language "en") and in Quebec French (language "fr"), using the words Quebecers search with,
such as "plombier", "déneigement" or "thermopompe". Elsewhere use English, and add French only
where a large francophone community lives.

cities: the municipalities, boroughs or towns that together cover the region, most populous
first, each with its two-letter province code as region (for example QC or ON).

Never include brands, chains, store names, other trades, or categories so broad that they mostly
return other kinds of businesses.
"""

CRITIC_INSTRUCTIONS = """\
You review the search terms of a draft plan for finding local businesses of one kind.
Remove:
- duplicates and near-duplicates: singular and plural, word order, spelling or accent variants
  of a term already kept. An English term and its French equivalent are not duplicates; keep both.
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
    language: Language


class City(BaseModel):
    name: str
    region: str = Field(description="Province code, e.g. QC")


class Dropped(BaseModel):
    text: str
    reason: str


class TokenUsage(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0


class SearchPlan(BaseModel):
    niche: str
    region: str
    sub_niches: list[Term]
    cities: list[City]
    dropped: list[Dropped]
    usage: TokenUsage = Field(default_factory=TokenUsage, description="LLM tokens spent planning")

    def queries(self) -> list[SearchQuery]:
        return [
            SearchQuery(term=term.text, city=city.name, region=city.region, language=term.language)
            for term in self.sub_niches
            for city in self.cities
        ]


class PlannerDraft(BaseModel):
    sub_niches: list[Term]
    cities: list[City]


class CriticVerdict(BaseModel):
    kept: list[Term]
    dropped: list[Dropped]


class PlanningError(RuntimeError):
    """The plan could not be made; the message says what to change."""


async def plan_search(niche: str, region: str, *, settings: Settings) -> SearchPlan:
    """Plan a search with the configured LLM, or replay a recorded plan in demo mode."""
    if settings.demo_mode:
        return cap_plan(recorded_plan(niche, region), settings.run_max_queries)
    if settings.llm_api_key is None:
        # A live run never guesses a plan (decision D13).
        msg = (
            "SERPER_API_KEY is set, so runs are live and need a planning model: set LLM_API_KEY "
            "(and LLM_BASE_URL and LLM_MODEL for a provider other than OpenAI), "
            "or unset SERPER_API_KEY to use demo mode."
        )
        raise PlanningError(msg)
    return await plan_with_model(
        niche, region, model=build_model(settings), max_queries=settings.run_max_queries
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


async def plan_with_model(niche: str, region: str, *, model: Model, max_queries: int) -> SearchPlan:
    draft, verdict, usage = await run_agents(niche, region, model=model)
    plan = SearchPlan(
        niche=niche,
        region=region,
        sub_niches=_kept_terms(draft.sub_niches, verdict.kept),
        cities=_usable_cities(draft.cities),
        dropped=verdict.dropped,
        usage=usage,
    )
    if not plan.sub_niches or not plan.cities:
        msg = f"The planner found no usable search terms or cities for {niche!r} in {region!r}"
        raise PlanningError(msg)
    return cap_plan(plan, max_queries)


async def run_agents(
    niche: str, region: str, *, model: Model
) -> tuple[PlannerDraft, CriticVerdict, TokenUsage]:
    """The planner's raw draft, the critic's raw verdict on it, and the tokens both spent."""
    # Traces would carry search terms to a third party; export stays off (decision D5).
    run_config = RunConfig(model=model, tracing_disabled=True)
    planner = Agent(name="planner", instructions=PLANNER_INSTRUCTIONS, output_type=PlannerDraft)
    critic = Agent(name="critic", instructions=CRITIC_INSTRUCTIONS, output_type=CriticVerdict)
    request = json.dumps({"niche": niche, "region": region}, ensure_ascii=False)
    try:
        draft_run = await Runner.run(planner, request, run_config=run_config)
        draft = draft_run.final_output_as(PlannerDraft, raise_if_incorrect_type=True)
        review = json.dumps(
            {"niche": niche, "region": region, "terms": draft.model_dump()["sub_niches"]},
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


def _usable_cities(cities: list[City]) -> list[City]:
    """Drop cities with a blank name or province code, and tidy the rest."""
    return [
        City(name=city.name.strip(), region=city.region.strip().upper())
        for city in cities
        if city.name.strip() and city.region.strip()
    ]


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


def recorded_plan(niche: str, region: str) -> SearchPlan:
    path = PLANS_DIR / f"{_slug(niche)}--{_slug(region)}.json"
    if not path.is_file():
        known = ", ".join(sorted(p.stem.replace("--", " in ") for p in PLANS_DIR.glob("*.json")))
        msg = (
            f"Demo mode has no recorded plan for {niche!r} in {region!r}. "
            f"Try one of: {known}. Set LLM_API_KEY and SERPER_API_KEY to plan new searches."
        )
        raise PlanningError(msg)
    return SearchPlan.model_validate_json(path.read_text(encoding="utf-8"))


def term_key(text: str) -> str:
    """Compare terms ignoring case, accents and extra spaces."""
    stripped = unicodedata.normalize("NFKD", text.casefold())
    return " ".join("".join(c for c in stripped if not unicodedata.combining(c)).split())


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", term_key(text)).strip("-")
