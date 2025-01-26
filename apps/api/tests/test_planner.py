import json
from collections.abc import AsyncIterator
from typing import Any

import pytest
from agents import Model, ModelResponse, ModelSettings, Usage
from agents.items import TResponseStreamEvent
from openai.types.responses import ResponseOutputMessage, ResponseOutputText
from pydantic import BaseModel

from siteless.models import Area
from siteless.planner import (
    City,
    Dropped,
    PlanningError,
    SearchPlan,
    Term,
    TokenUsage,
    cap_plan,
    plan_search,
    plan_with_model,
)
from siteless.settings import Settings


class ScriptedModel(Model):
    """Answers each agent turn with the next scripted JSON payload, and records the prompts."""

    def __init__(self, *payloads: BaseModel) -> None:
        self.payloads = list(payloads)
        self.instructions: list[str | None] = []

    async def get_response(
        self, system_instructions: str | None, *args: Any, **kwargs: Any
    ) -> ModelResponse:
        self.instructions.append(system_instructions)
        text = ResponseOutputText(
            text=self.payloads.pop(0).model_dump_json(), type="output_text", annotations=[]
        )
        message = ResponseOutputMessage(
            id="msg", content=[text], role="assistant", status="completed", type="message"
        )
        usage = Usage(requests=1, input_tokens=100, output_tokens=20, total_tokens=120)
        return ModelResponse(output=[message], usage=usage, response_id=None)

    def stream_response(self, *args: Any, **kwargs: Any) -> AsyncIterator[TResponseStreamEvent]:
        raise NotImplementedError

    def get_default_model_settings(self) -> ModelSettings | None:
        return None


class Draft(BaseModel):
    country: str = "CA"
    niche_en: str = "plumber"
    sub_niches: list[Term]
    cities: list[City]


class Verdict(BaseModel):
    kept: list[Term]
    dropped: list[Dropped]


EN_PLUMBER = Term(text="plumber", language="en")
FR_PLUMBER = Term(text="plombier", language="fr")
WALMART = Term(text="Walmart", language="en")
MONTREAL = City(name="Montréal", region="QC")
LAVAL = City(name="Laval", region="QC")


def make_plan(terms: int, cities: int) -> SearchPlan:
    return SearchPlan(
        niche="plumber",
        region="Montreal",
        country="CA",
        sub_niches=[Term(text=f"term {i}", language="en") for i in range(terms)],
        cities=[City(name=f"City {i}", region="QC") for i in range(cities)],
        dropped=[],
    )


def test_queries_cross_every_term_with_every_city() -> None:
    plan = SearchPlan(
        niche="plumber",
        region="Montreal",
        country="CA",
        sub_niches=[EN_PLUMBER, FR_PLUMBER],
        cities=[MONTREAL, LAVAL],
        dropped=[],
    )

    queries = plan.queries()

    assert [(q.term, q.city, q.language) for q in queries] == [
        ("plumber", "Montréal", "en"),
        ("plumber", "Laval", "en"),
        ("plombier", "Montréal", "fr"),
        ("plombier", "Laval", "fr"),
    ]
    assert {q.region for q in queries} == {"QC"}
    assert {q.country for q in queries} == {"CA"}


def test_cap_leaves_a_small_plan_alone() -> None:
    plan = make_plan(terms=4, cities=5)

    assert cap_plan(plan, max_queries=20) == plan


def test_cap_trims_the_longer_list_from_the_tail_and_says_why() -> None:
    capped = cap_plan(make_plan(terms=4, cities=50), max_queries=20)

    assert len(capped.queries()) <= 20
    assert [t.text for t in capped.sub_niches] == ["term 0", "term 1", "term 2", "term 3"]
    assert [c.name for c in capped.cities] == [f"City {i}" for i in range(5)]
    assert len(capped.dropped) == 45
    assert all("cap of 20" in d.reason for d in capped.dropped)


def test_cap_trims_terms_too_when_needed() -> None:
    capped = cap_plan(make_plan(terms=8, cities=8), max_queries=10)

    assert len(capped.sub_niches) == 3
    assert len(capped.cities) == 3


async def test_plan_with_model_applies_the_critic_and_the_cap() -> None:
    model = ScriptedModel(
        Draft(sub_niches=[EN_PLUMBER, FR_PLUMBER, WALMART], cities=[MONTREAL, LAVAL]),
        Verdict(
            kept=[EN_PLUMBER, FR_PLUMBER],
            dropped=[Dropped(text="Walmart", reason="a retail chain, not a plumber")],
        ),
    )

    plan = await plan_with_model("plumber", "Montreal", model=model, max_queries=2)

    assert [t.text for t in plan.sub_niches] == ["plumber", "plombier"]
    assert [c.name for c in plan.cities] == ["Montréal"]
    assert [d.text for d in plan.dropped] == ["Walmart", "Laval"]
    assert len(model.instructions) == 2
    assert model.instructions[0] != model.instructions[1]


async def test_plan_with_model_ignores_terms_the_critic_invented_and_exact_repeats() -> None:
    model = ScriptedModel(
        Draft(sub_niches=[EN_PLUMBER, FR_PLUMBER], cities=[MONTREAL]),
        Verdict(
            kept=[
                EN_PLUMBER,
                Term(text="  PLUMBER ", language="en"),
                Term(text="casino", language="en"),
                FR_PLUMBER,
            ],
            dropped=[],
        ),
    )

    plan = await plan_with_model("plumber", "Montreal", model=model, max_queries=150)

    assert [t.text for t in plan.sub_niches] == ["plumber", "plombier"]


async def test_the_critic_decides_membership_but_not_order_or_language() -> None:
    model = ScriptedModel(
        Draft(sub_niches=[EN_PLUMBER, FR_PLUMBER], cities=[MONTREAL]),
        Verdict(kept=[Term(text="Plombier", language="en"), EN_PLUMBER], dropped=[]),
    )

    plan = await plan_with_model("plumber", "Montreal", model=model, max_queries=1)

    assert plan.sub_niches == [EN_PLUMBER]
    assert [d.text for d in plan.dropped] == ["plombier"]


async def test_plan_with_model_drops_blank_terms_and_cities() -> None:
    blank = Term(text="  ", language="en")
    model = ScriptedModel(
        Draft(
            sub_niches=[EN_PLUMBER, blank],
            cities=[City(name=" ", region="QC"), City(name="Laval", region=" qc ")],
        ),
        Verdict(kept=[EN_PLUMBER, blank], dropped=[]),
    )

    plan = await plan_with_model("plumber", "Montreal", model=model, max_queries=150)

    assert plan.sub_niches == [EN_PLUMBER]
    assert plan.cities == [City(name="Laval", region="QC")]


async def test_plan_with_model_resolves_the_country_and_keeps_local_languages() -> None:
    klempner = Term(text="Klempner", language="de")
    model = ScriptedModel(
        Draft(
            country=" de ",
            niche_en=" plumber ",
            sub_niches=[klempner],
            cities=[City(name="Berlin", region=""), City(name="Potsdam", region="Brandenburg")],
        ),
        Verdict(kept=[klempner], dropped=[]),
    )

    plan = await plan_with_model("Klempner", "Berlin", model=model, max_queries=150)

    assert plan.country == "DE"
    assert plan.niche_en == "plumber", "categories are matched on the English niche"
    assert "niche_en" in (model.instructions[0] or "")
    assert [(c.name, c.region) for c in plan.cities] == [
        ("Berlin", ""),
        ("Potsdam", "Brandenburg"),
    ]
    assert [(q.q, q.country, q.language) for q in plan.queries()] == [
        ("Klempner Berlin", "DE", "de"),
        ("Klempner Potsdam, Brandenburg", "DE", "de"),
    ]


@pytest.mark.parametrize("country", ["", "XX", "Germany", "DEU", "XK", "AC"])
async def test_plan_with_model_refuses_a_place_it_cannot_put_in_a_country(country: str) -> None:
    model = ScriptedModel(
        Draft(country=country, sub_niches=[EN_PLUMBER], cities=[MONTREAL]),
        Verdict(kept=[EN_PLUMBER], dropped=[]),
    )

    with pytest.raises(PlanningError, match="add the country"):
        await plan_with_model("plumber", "Springfield", model=model, max_queries=150)


async def test_plan_with_model_asks_for_the_country_of_an_ambiguous_place() -> None:
    model = ScriptedModel(
        Draft(country="", sub_niches=[EN_PLUMBER], cities=[City(name="Springfield", region="")]),
        Verdict(kept=[EN_PLUMBER], dropped=[]),
    )

    with pytest.raises(PlanningError, match="more than one country; add the country"):
        await plan_with_model("plumber", "Springfield", model=model, max_queries=150)
    assert model.instructions[0] is not None
    assert "return an empty country" in model.instructions[0]


async def test_plan_with_model_reads_uk_as_great_britain() -> None:
    model = ScriptedModel(
        Draft(country="UK", sub_niches=[EN_PLUMBER], cities=[City(name="Manchester", region="")]),
        Verdict(kept=[EN_PLUMBER], dropped=[]),
    )

    plan = await plan_with_model("plumber", "Manchester", model=model, max_queries=150)

    assert plan.country == "GB"


async def test_plan_with_model_normalises_language_codes_and_drops_unreadable_ones() -> None:
    terms = [
        Term(text="cabeleireiro", language="pt-BR"),
        Term(text="salão de beleza", language=" PT "),
        Term(text="hair salon", language="English"),
    ]
    model = ScriptedModel(
        Draft(country="BR", sub_niches=terms, cities=[City(name="São Paulo", region="SP")]),
        Verdict(kept=terms, dropped=[]),
    )

    plan = await plan_with_model("cabeleireiro", "São Paulo", model=model, max_queries=150)

    assert [(t.text, t.language) for t in plan.sub_niches] == [
        ("cabeleireiro", "pt"),
        ("salão de beleza", "pt"),
    ]
    assert [d.text for d in plan.dropped] == ["hair salon"]
    assert "language code" in plan.dropped[0].reason


async def test_plan_with_model_keeps_at_most_three_languages() -> None:
    terms = [
        Term(text="electricista", language="es"),
        Term(text="electricista urgent", language="ca"),
        Term(text="electrician", language="en"),
        Term(text="électricien", language="fr"),
        Term(text="instalador eléctrico", language="es"),
    ]
    model = ScriptedModel(
        Draft(country="ES", sub_niches=terms, cities=[City(name="Barcelona", region="CT")]),
        Verdict(kept=terms, dropped=[]),
    )

    plan = await plan_with_model("electricista", "Barcelona", model=model, max_queries=150)

    assert {t.language for t in plan.sub_niches} == {"es", "ca", "en"}
    assert [t.text for t in plan.sub_niches][-1] == "instalador eléctrico"
    assert [d.text for d in plan.dropped] == ["électricien"]
    assert "3 languages" in plan.dropped[0].reason


async def test_plan_with_model_reports_the_tokens_of_both_agents() -> None:
    model = ScriptedModel(
        Draft(sub_niches=[EN_PLUMBER], cities=[MONTREAL]),
        Verdict(kept=[EN_PLUMBER], dropped=[]),
    )

    plan = await plan_with_model("plumber", "Montreal", model=model, max_queries=150)

    assert plan.usage == TokenUsage(input_tokens=200, output_tokens=40)


async def test_plan_with_model_fails_clearly_when_nothing_is_left() -> None:
    model = ScriptedModel(
        Draft(sub_niches=[WALMART], cities=[MONTREAL]),
        Verdict(kept=[], dropped=[Dropped(text="Walmart", reason="a chain")]),
    )

    with pytest.raises(PlanningError, match="no usable search terms"):
        await plan_with_model("plumber", "Montreal", model=model, max_queries=150)


async def test_plan_with_model_wraps_malformed_model_output() -> None:
    model = ScriptedModel(Verdict(kept=[], dropped=[]))

    with pytest.raises(PlanningError, match="LLM_MODEL"):
        await plan_with_model("plumber", "Montreal", model=model, max_queries=150)


async def test_demo_mode_returns_the_recorded_plan_capped() -> None:
    settings = Settings(serper_api_key=None, llm_api_key=None, run_max_queries=3)

    plan = await plan_search("Plumber", "Montréal", settings=settings)

    assert plan.niche == "plumber"
    assert any(t.language == "fr" for t in plan.sub_niches)
    assert 0 < len(plan.queries()) <= 3


async def test_demo_mode_has_a_plan_outside_canada_in_the_local_language() -> None:
    plan = await plan_search("Klempner", "Berlin", settings=Settings(serper_api_key=None))

    assert plan.country == "DE"
    assert {t.language for t in plan.sub_niches} == {"de"}
    assert plan.queries()[0].q == "Klempner Berlin"


async def test_demo_mode_refuses_unknown_niches_with_a_way_out() -> None:
    with pytest.raises(PlanningError, match="LLM_API_KEY") as error:
        await plan_search(
            "astronaut", "Montreal", settings=Settings(serper_api_key=None, llm_api_key=None)
        )

    assert "Klempner in Berlin, landscaper in Quebec City, plumber in Montreal" in str(error.value)


async def test_the_model_planner_without_a_key_says_how_to_plan_for_free() -> None:
    settings = Settings(serper_api_key="serper-test-key", llm_api_key=None)

    with pytest.raises(PlanningError, match=r"LLM_API_KEY is not set.*PLANNER=auto") as error:
        await plan_search("plumber", "Montreal", settings=settings)

    assert "Demo mode" not in str(error.value)


def test_recorded_plans_are_valid() -> None:
    from siteless.planner import PLANS_DIR

    paths = sorted(PLANS_DIR.glob("*.json"))
    assert paths
    for path in paths:
        SearchPlan.model_validate(json.loads(path.read_text()))


def located(name: str, lat: float | None, lng: float | None, radius_km: float | None) -> City:
    return City(name=name, region="QC", lat=lat, lng=lng, radius_km=radius_km)


async def plan_cities(*cities: City) -> list[City]:
    model = ScriptedModel(
        Draft(sub_niches=[EN_PLUMBER], cities=list(cities)),
        Verdict(kept=[EN_PLUMBER], dropped=[]),
    )
    plan = await plan_with_model("plumber", "Montreal", model=model, max_queries=150)
    return plan.cities


async def test_the_planner_is_asked_for_city_coordinates() -> None:
    model = ScriptedModel(
        Draft(sub_niches=[EN_PLUMBER], cities=[MONTREAL]), Verdict(kept=[EN_PLUMBER], dropped=[])
    )

    await plan_with_model("plumber", "Montreal", model=model, max_queries=150)

    assert "radius_km" in (model.instructions[0] or "")


async def test_city_coordinates_are_kept_and_the_radius_bounded_to_1_to_50_km() -> None:
    cities = await plan_cities(
        located("Montréal", 45.50, -73.57, 80), located("Laval", 45.61, -73.71, 0.2)
    )

    assert [(c.lat, c.lng, c.radius_km) for c in cities] == [
        (45.50, -73.57, 50),
        (45.61, -73.71, 1),
    ]


async def test_incomplete_or_impossible_coordinates_are_cleared_but_the_city_kept() -> None:
    cities = await plan_cities(
        located("Montréal", 95.0, -73.57, 10),
        located("Laval", 45.61, -190.0, 10),
        located("Longueuil", 45.53, -73.52, None),
        located("Brossard", None, -73.47, 6),
        located("Terrebonne", float("nan"), -73.65, 6),
    )

    assert [c.name for c in cities] == ["Montréal", "Laval", "Longueuil", "Brossard", "Terrebonne"]
    assert all((c.lat, c.lng, c.radius_km) == (None, None, None) for c in cities)


async def test_a_city_placed_far_from_the_others_loses_its_coordinates() -> None:
    cities = await plan_cities(
        located("Montréal", 45.50, -73.57, 15),
        located("Laval", 48.86, 2.35, 10),  # Paris, France
        located("Longueuil", 45.53, -73.52, 8),
        located("Brossard", 45.46, -73.47, 6),
    )

    assert [c.name for c in cities if c.lat is None] == ["Laval"]


async def test_widely_spread_cities_of_a_large_region_keep_their_coordinates() -> None:
    cities = await plan_cities(
        located("Toronto", 43.65, -79.38, 20),
        located("Montréal", 45.50, -73.57, 15),
        located("Vancouver", 49.28, -123.12, 8),
        located("Calgary", 51.04, -114.07, 20),
    )

    assert all(c.lat is not None for c in cities)


def test_plans_stored_without_coordinates_stay_valid() -> None:
    plan = SearchPlan.model_validate(
        {**make_plan(1, 1).model_dump(), "cities": [{"name": "Laval", "region": "QC"}]}
    )

    assert plan.cities == [City(name="Laval", region="QC")]
    assert plan.cities[0].lat is None


KREUZBERG = Area(lat=52.4986, lng=13.403, radius_km=2.0)
ELEKTRIKER = Term(text="Elektriker", language="de")


def area_model(cities: list[City], country: str = "DE") -> ScriptedModel:
    return ScriptedModel(
        Draft(country=country, niche_en="electrician", sub_niches=[ELEKTRIKER], cities=cities),
        Verdict(kept=[ELEKTRIKER], dropped=[]),
    )


async def test_an_area_plan_has_one_city_named_by_the_planner_with_the_given_circle() -> None:
    named = City(name=" Kreuzberg ", region=" Berlin ", lat=1.0, lng=2.0, radius_km=40)
    model = area_model([named, City(name="Neukölln", region="Berlin")])

    plan = await plan_with_model("Elektriker", KREUZBERG, model=model, max_queries=150)

    assert plan.area == KREUZBERG
    assert (plan.region, plan.country) == ("Kreuzberg", "DE")
    assert plan.cities == [
        City(name="Kreuzberg", region="Berlin", lat=52.4986, lng=13.403, radius_km=2.0)
    ]
    (query,) = plan.queries()
    assert (query.q, query.city, query.area) == ("Elektriker", "Kreuzberg", KREUZBERG)


async def test_the_planner_is_asked_about_the_area_not_a_region() -> None:
    model = area_model([City(name="Kreuzberg", region="")])

    await plan_with_model("Elektriker", KREUZBERG, model=model, max_queries=150)

    assert model.instructions[0] is not None
    assert "exactly one city: the area itself" in model.instructions[0]


async def test_an_unnamed_area_is_named_by_its_centre() -> None:
    model = area_model([City(name="  ", region="")])

    plan = await plan_with_model("Elektriker", KREUZBERG, model=model, max_queries=150)

    assert plan.cities[0].name == "Area around 52.499, 13.403"


@pytest.mark.parametrize("country", ["", "XX", "Atlantis"])
async def test_an_area_with_no_country_is_refused_with_a_fix(country: str) -> None:
    model = area_model([City(name="Open sea", region="")], country=country)

    with pytest.raises(PlanningError, match="move the area over land"):
        await plan_with_model("Elektriker", KREUZBERG, model=model, max_queries=150)


async def test_an_area_plan_is_capped_on_its_terms() -> None:
    terms = [Term(text=f"Elektriker {i}", language="de") for i in range(5)]
    model = ScriptedModel(
        Draft(country="DE", sub_niches=terms, cities=[City(name="Kreuzberg", region="")]),
        Verdict(kept=terms, dropped=[]),
    )

    plan = await plan_with_model("Elektriker", KREUZBERG, model=model, max_queries=2)

    assert len(plan.queries()) == 2
    assert [c.name for c in plan.cities] == ["Kreuzberg"]


DEMO = Settings(serper_api_key=None, llm_api_key=None)


async def test_demo_area_inside_a_recorded_city_searches_that_city() -> None:
    laval = Area(lat=45.60, lng=-73.71, radius_km=3)

    plan = await plan_search("plumber", laval, settings=DEMO)

    assert [c.name for c in plan.cities] == ["Laval"]
    assert plan.region == "Laval"
    assert plan.area is None
    assert plan.queries()[0].q == "plumber Laval, QC"
    assert any(d.text == "Montréal" and "outside" in d.reason for d in plan.dropped)


async def test_demo_area_covering_several_cities_keeps_all_of_them() -> None:
    island = Area(lat=45.53, lng=-73.62, radius_km=15)

    plan = await plan_search("plumber", island, settings=DEMO)

    assert {"Montréal", "Laval", "Longueuil"} <= {c.name for c in plan.cities}


async def test_demo_area_between_cities_takes_the_nearest() -> None:
    near_potsdam = Area(lat=52.42, lng=13.10, radius_km=1)

    plan = await plan_search("Klempner", near_potsdam, settings=DEMO)

    assert [c.name for c in plan.cities] == ["Potsdam"]


@pytest.mark.parametrize(
    ("niche", "area"),
    [
        ("plumber", Area(lat=35.68, lng=139.76, radius_km=5)),
        ("astronaut", Area(lat=45.60, lng=-73.71, radius_km=3)),
        ("plumber", Area(lat=46.10, lng=-73.71, radius_km=3)),
    ],
)
async def test_demo_area_far_from_a_recording_is_refused_with_the_demo_searches(
    niche: str, area: Area
) -> None:
    with pytest.raises(PlanningError, match="Demo mode has no recorded plan") as error:
        await plan_search(niche, area, settings=DEMO)

    assert "plumber in Montreal" in str(error.value)
