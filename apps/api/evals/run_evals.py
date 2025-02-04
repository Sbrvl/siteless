"""Score the planner against the fixed eval set; exit non-zero when a threshold is missed.

Offline (default) replays the recorded raw model outputs in evals/recorded/ (the planner's draft
and the critic's verdict per case) through plan_with_model, so the merge, guards and cap run.
`--live` asks the configured LLM (LLM_API_KEY, LLM_BASE_URL, LLM_MODEL) for new outputs for every
case first, and replaces the recordings only when every case succeeded.
`--planner deterministic` scores the free planner instead, on the GeoNames extract in
evals/gazetteer/ (see extract_gazetteer.py), against its own thresholds.
"""

import argparse
import asyncio
import sys
from collections.abc import AsyncIterator, Awaitable
from dataclasses import dataclass, replace
from pathlib import Path

import yaml
from agents import Model, ModelResponse, Usage
from agents.items import TResponseStreamEvent
from openai.types.responses import ResponseOutputMessage, ResponseOutputText
from pydantic import BaseModel, TypeAdapter, model_validator

from siteless.categories import normalise_category
from siteless.deterministic_planner import DeterministicPlanner
from siteless.gazetteer.store import MemoryGazetteer
from siteless.models import Area
from siteless.planner import (
    CriticVerdict,
    PlannerDraft,
    PlanningError,
    SearchPlan,
    Where,
    build_model,
    plan_with_model,
    run_agents,
    term_key,
)
from siteless.settings import get_settings

EVALS_DIR = Path(__file__).resolve().parent
DATASET = EVALS_DIR / "dataset.yaml"
# Cases the free planner was never tuned on (deterministic planner only; see holdout.yaml).
HOLDOUT = EVALS_DIR / "holdout.yaml"
RECORDED_DIR = EVALS_DIR / "recorded"
GAZETTEER_DIR = EVALS_DIR / "gazetteer"

# Fixed rather than read from RUN_MAX_QUERIES, so the gate does not depend on the environment.
MAX_QUERIES = 150


@dataclass(frozen=True)
class Thresholds:
    min_recall: float
    max_off_target: float
    max_duplicates: float
    min_city_recall: float
    max_off_province: float
    # A wrong country sends every query to the wrong place, so no miss is tolerated.
    min_country_accuracy: float
    # Which extra languages a bilingual place deserves is a judgement call.
    min_language_accuracy: float
    # The English niche drives the off-niche penalty in every language, so it must always map.
    min_category_accuracy: float


MODEL_THRESHOLDS = Thresholds(
    min_recall=0.8,
    max_off_target=0.1,
    max_duplicates=0.0,
    min_city_recall=0.8,
    max_off_province=0.0,
    min_country_accuracy=1.0,
    min_language_accuracy=0.9,
    min_category_accuracy=1.0,
)
# The free planner's floors (docs/evals.md). Its rules were tuned on dataset.yaml, so those scores
# (0.87 recall, 0.72 city recall) are training scores and its floor only guards against
# regressions. The held-out set's floors sit one missed case under its scores (1.00, 0.91), since
# those are the scores to expect on places nobody tuned for. Its terms come from a fixed
# dictionary and its towns from GeoNames (no place under 15,000 people); country, languages,
# categories and the budget guards are held to the model's standard on both sets.
DETERMINISTIC_THRESHOLDS = Thresholds(
    min_recall=0.85,
    max_off_target=0.05,
    max_duplicates=0.0,
    min_city_recall=0.7,
    max_off_province=0.0,
    min_country_accuracy=1.0,
    min_language_accuracy=0.9,
    min_category_accuracy=1.0,
)
HOLDOUT_THRESHOLDS = replace(DETERMINISTIC_THRESHOLDS, min_recall=0.95, min_city_recall=0.85)


class Case(BaseModel):
    id: str
    niche: str
    # Exactly one: a region typed by name, or an area on the map (a circle, decision D22).
    region: str = ""
    area: Area | None = None
    # A place in several countries must be refused with a request for the country, not planned.
    refuses: bool = False
    country: str = ""
    province: str | None = None
    cities: list[list[str]] = []
    languages: list[str] = []
    optional_languages: list[str] = []
    must_include: list[list[str]] = []
    must_exclude: list[str] = []
    category: str | None = None

    @model_validator(mode="after")
    def _one_place(self) -> "Case":
        if bool(self.region) == (self.area is not None):
            msg = f"case {self.id} needs exactly one of region and area"
            raise ValueError(msg)
        return self

    @property
    def where(self) -> Where:
        return self.area if self.area is not None else self.region


class Scores(BaseModel):
    recall: float
    off_target: float
    duplicates: float
    city_recall: float
    off_province: float
    country: bool
    languages: bool
    category: bool


class Recording(BaseModel):
    """The raw outputs of both agents for one case."""

    draft: PlannerDraft
    verdict: CriticVerdict


class ReplayModel(Model):
    """Answers each agent turn with the next recorded output, so replays run the real planner."""

    def __init__(self, outputs: list[str]) -> None:
        self.outputs = list(outputs)

    async def get_response(self, *args: object, **kwargs: object) -> ModelResponse:
        text = ResponseOutputText(text=self.outputs.pop(0), type="output_text", annotations=[])
        message = ResponseOutputMessage(
            id="replay", content=[text], role="assistant", status="completed", type="message"
        )
        return ModelResponse(output=[message], usage=Usage(), response_id=None)

    def stream_response(
        self, *args: object, **kwargs: object
    ) -> AsyncIterator[TResponseStreamEvent]:
        msg = "replays are not streamed"
        raise NotImplementedError(msg)


def load_cases(path: Path = DATASET) -> list[Case]:
    return TypeAdapter(list[Case]).validate_python(yaml.safe_load(path.read_text("utf-8")))


def recall(terms: list[str], must_include: list[list[str]]) -> float:
    """Share of required concepts that at least one term covers."""
    if not must_include:
        return 1.0
    keys = [term_key(t) for t in terms]
    covered = sum(
        any(term_key(alt) in k for alt in concept for k in keys) for concept in must_include
    )
    return covered / len(must_include)


def off_target_rate(terms: list[str], must_exclude: list[str]) -> float:
    if not terms:
        return 0.0
    banned = [term_key(b) for b in must_exclude]
    return sum(any(b in term_key(t) for b in banned) for t in terms) / len(terms)


def duplicate_rate(terms: list[str]) -> float:
    """Share of terms that repeat an earlier one up to case, accents, plurals and word order."""
    if not terms:
        return 0.0
    seen: set[str] = set()
    repeats = 0
    for term in terms:
        key = _loose_key(term)
        repeats += key in seen
        seen.add(key)
    return repeats / len(terms)


def _loose_key(term: str) -> str:
    return " ".join(sorted(w.removesuffix("s").removesuffix("x") for w in term_key(term).split()))


def off_province_rate(regions: list[str], province: str | None) -> float:
    if not regions or province is None:
        return 0.0
    return sum(r.strip().upper() != province.upper() for r in regions) / len(regions)


def languages_match(used: set[str], case: Case) -> bool:
    """Every expected language is searched, and no language outside the expected or optional."""
    return set(case.languages) <= used <= {*case.languages, *case.optional_languages}


def score(case: Case, plan: SearchPlan) -> Scores:
    terms = [t.text for t in plan.sub_niches]
    return Scores(
        recall=recall(terms, case.must_include),
        off_target=off_target_rate(terms, case.must_exclude),
        duplicates=duplicate_rate(terms),
        city_recall=recall([c.name for c in plan.cities], case.cities),
        off_province=off_province_rate([c.region for c in plan.cities], case.province),
        country=plan.country == case.country,
        languages=languages_match({t.language for t in plan.sub_niches}, case),
        category=case.category in {None, normalise_category([plan.niche_en])},
    )


def failures(scores: list[Scores], limits: Thresholds = MODEL_THRESHOLDS) -> list[str]:
    """Threshold misses on the means across cases; empty when the planner passes."""
    mean_recall = sum(s.recall for s in scores) / len(scores)
    mean_off_target = sum(s.off_target for s in scores) / len(scores)
    worst_duplicates = max(s.duplicates for s in scores)
    mean_city_recall = sum(s.city_recall for s in scores) / len(scores)
    worst_off_province = max(s.off_province for s in scores)
    country_accuracy = sum(s.country for s in scores) / len(scores)
    language_accuracy = sum(s.languages for s in scores) / len(scores)
    category_accuracy = sum(s.category for s in scores) / len(scores)
    checks = [
        (mean_recall < limits.min_recall, f"recall {mean_recall:.2f} < {limits.min_recall}"),
        (
            mean_off_target > limits.max_off_target,
            f"off-target {mean_off_target:.2f} > {limits.max_off_target}",
        ),
        (
            worst_duplicates > limits.max_duplicates,
            f"duplicates {worst_duplicates:.2f} > {limits.max_duplicates}",
        ),
        (
            mean_city_recall < limits.min_city_recall,
            f"city recall {mean_city_recall:.2f} < {limits.min_city_recall}",
        ),
        (
            worst_off_province > limits.max_off_province,
            f"off-province {worst_off_province:.2f} > {limits.max_off_province}",
        ),
        (
            country_accuracy < limits.min_country_accuracy,
            f"country accuracy {country_accuracy:.2f} < {limits.min_country_accuracy}",
        ),
        (
            language_accuracy < limits.min_language_accuracy,
            f"language accuracy {language_accuracy:.2f} < {limits.min_language_accuracy}",
        ),
        (
            category_accuracy < limits.min_category_accuracy,
            f"category accuracy {category_accuracy:.2f} < {limits.min_category_accuracy}",
        ),
    ]
    return [message for missed, message in checks if missed]


async def _expect(case: Case, planning: Awaitable[SearchPlan]) -> SearchPlan | None:
    """The case's plan, or None when the case is refused as it must be; else PlanningError."""
    try:
        plan = await planning
    except PlanningError:
        if case.refuses:
            return None
        raise
    if case.refuses:
        msg = f"planned {plan.region!r} in {plan.country} instead of refusing it"
        raise PlanningError(msg)
    return plan


async def replay(case: Case, recording: Recording) -> SearchPlan | None:
    """The model planner's plan from the recorded outputs, or None for a proper refusal."""
    outputs = [recording.draft.model_dump_json(), recording.verdict.model_dump_json()]
    model = ReplayModel(outputs)
    return await _expect(
        case, plan_with_model(case.niche, case.where, model=model, max_queries=MAX_QUERIES)
    )


def deterministic_planner() -> DeterministicPlanner:
    return DeterministicPlanner(MemoryGazetteer.from_folder(GAZETTEER_DIR))


async def plan_deterministic(case: Case, planner: DeterministicPlanner) -> SearchPlan | None:
    """The free planner's plan on the GeoNames extract, or None for a proper refusal."""
    return await _expect(case, planner.plan(case.niche, case.where, max_queries=MAX_QUERIES))


def load_recording(case: Case) -> Recording:
    return Recording.model_validate_json((RECORDED_DIR / f"{case.id}.json").read_text("utf-8"))


async def record(cases: list[Case]) -> list[Recording]:
    """Ask the live model for every case; a case that yields no plan fails the whole recording."""
    model = build_model(get_settings())
    recordings = []
    for case in cases:
        draft, verdict, _ = await run_agents(case.niche, case.where, model=model)
        recording = Recording(draft=draft, verdict=verdict)
        await replay(case, recording)
        recordings.append(recording)
    return recordings


def save(cases: list[Case], recordings: list[Recording]) -> None:
    for case, recording in zip(cases, recordings, strict=True):
        text = recording.model_dump_json(indent=2, ensure_ascii=False) + "\n"
        (RECORDED_DIR / f"{case.id}.json").write_text(text, encoding="utf-8")


async def evaluate(
    cases: list[Case], deterministic: DeterministicPlanner | None = None
) -> tuple[list[tuple[Case, Scores]], list[str]]:
    """Scores for the cases that planned, and a miss for each that ended the wrong way.

    Replays the model's recordings, or plans with the deterministic planner when given one."""
    scored, misses = [], []
    for case in cases:
        try:
            plan = (
                await replay(case, load_recording(case))
                if deterministic is None
                else await plan_deterministic(case, deterministic)
            )
        except PlanningError as exc:
            misses.append(f"{case.id}: {exc}")
            continue
        if plan is not None:
            scored.append((case, score(case, plan)))
    return scored, misses


def summary(scored: list[tuple[Case, Scores]]) -> str:
    """The set's mean recall and city recall, the two scores the free planner trades on."""
    scores = [s for _, s in scored]
    mean_recall = sum(s.recall for s in scores) / len(scores)
    mean_cities = sum(s.city_recall for s in scores) / len(scores)
    return f"mean recall {mean_recall:.2f}, mean city recall {mean_cities:.2f}\n"


def report(scored: list[tuple[Case, Scores]]) -> str:
    header = "recall  off-target  duplicates  cities  off-province  country  languages  category"
    lines = [f"{'case':32} {header}"]
    for case, s in scored:
        lines.append(
            f"{case.id:32} {s.recall:6.2f}  {s.off_target:10.2f}  {s.duplicates:10.2f}  "
            f"{s.city_recall:6.2f}  {s.off_province:12.2f}  {_mark(s.country):>7}  "
            f"{_mark(s.languages):>9}  {_mark(s.category):>8}"
        )
    return "\n".join(lines) + "\n"


def _mark(ok: bool) -> str:
    return "ok" if ok else "WRONG"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="re-record with the live LLM first")
    parser.add_argument(
        "--planner",
        choices=["llm", "deterministic"],
        default="llm",
        help="score the model planner's recordings (default) or the free planner",
    )
    args = parser.parse_args(argv)
    cases = load_cases()
    if args.planner == "deterministic":
        planner = deterministic_planner()
        codes = []
        sets = (
            ("tuned set", DATASET, DETERMINISTIC_THRESHOLDS),
            ("held-out set", HOLDOUT, HOLDOUT_THRESHOLDS),
        )
        for title, path, limits in sets:
            sys.stdout.write(f"{title} ({path.name})\n")
            scored, misses = asyncio.run(evaluate(load_cases(path), planner))
            codes.append(_finish(scored, misses, limits))
        return max(codes)
    if args.live:
        try:
            recordings = asyncio.run(record(cases))
        except PlanningError as exc:
            sys.stderr.write(f"FAIL live recording, recordings left unchanged: {exc}\n")
            return 1
        save(cases, recordings)
    scored, misses = asyncio.run(evaluate(cases))
    return _finish(scored, misses, MODEL_THRESHOLDS)


def _finish(scored: list[tuple[Case, Scores]], misses: list[str], limits: Thresholds) -> int:
    if not misses:
        sys.stdout.write(report(scored) + summary(scored))
        misses = failures([s for _, s in scored], limits)
    for miss in misses:
        sys.stderr.write(f"FAIL {miss}\n")
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
