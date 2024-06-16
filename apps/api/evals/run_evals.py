"""Score the planner against the fixed eval set; exit non-zero when a threshold is missed.

Offline (default) replays the recorded raw model outputs in evals/recorded/ (the planner's draft
and the critic's verdict per case) through plan_with_model, so the merge, guards and cap run.
`--live` asks the configured LLM (LLM_API_KEY, LLM_BASE_URL, LLM_MODEL) for new outputs for every
case first, and replaces the recordings only when every case succeeded.
"""

import argparse
import asyncio
import sys
from collections.abc import AsyncIterator
from pathlib import Path

import yaml
from agents import Model, ModelResponse, Usage
from agents.items import TResponseStreamEvent
from openai.types.responses import ResponseOutputMessage, ResponseOutputText
from pydantic import BaseModel, TypeAdapter

from siteless.planner import (
    CriticVerdict,
    PlannerDraft,
    PlanningError,
    SearchPlan,
    build_model,
    plan_with_model,
    run_agents,
    term_key,
)
from siteless.settings import get_settings

EVALS_DIR = Path(__file__).resolve().parent
DATASET = EVALS_DIR / "dataset.yaml"
RECORDED_DIR = EVALS_DIR / "recorded"

# Fixed rather than read from RUN_MAX_QUERIES, so the gate does not depend on the environment.
MAX_QUERIES = 150
MIN_RECALL = 0.8
MAX_OFF_TARGET = 0.1
MAX_DUPLICATES = 0.0
MIN_CITY_RECALL = 0.8
MAX_OFF_PROVINCE = 0.0


class Case(BaseModel):
    id: str
    niche: str
    region: str
    province: str
    cities: list[list[str]]
    french: bool
    must_include: list[list[str]]
    must_exclude: list[str]


class Scores(BaseModel):
    recall: float
    off_target: float
    duplicates: float
    city_recall: float
    off_province: float
    french: bool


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


def off_province_rate(regions: list[str], province: str) -> float:
    if not regions:
        return 0.0
    return sum(r.strip().upper() != province.upper() for r in regions) / len(regions)


def score(case: Case, plan: SearchPlan) -> Scores:
    terms = [t.text for t in plan.sub_niches]
    return Scores(
        recall=recall(terms, case.must_include),
        off_target=off_target_rate(terms, case.must_exclude),
        duplicates=duplicate_rate(terms),
        city_recall=recall([c.name for c in plan.cities], case.cities),
        off_province=off_province_rate([c.region for c in plan.cities], case.province),
        french=any(t.language == "fr" for t in plan.sub_niches),
    )


def failures(scores: list[Scores]) -> list[str]:
    """Threshold misses on the means across cases; empty when the planner passes."""
    mean_recall = sum(s.recall for s in scores) / len(scores)
    mean_off_target = sum(s.off_target for s in scores) / len(scores)
    worst_duplicates = max(s.duplicates for s in scores)
    mean_city_recall = sum(s.city_recall for s in scores) / len(scores)
    worst_off_province = max(s.off_province for s in scores)
    misses = []
    if mean_recall < MIN_RECALL:
        misses.append(f"recall {mean_recall:.2f} < {MIN_RECALL}")
    if mean_off_target > MAX_OFF_TARGET:
        misses.append(f"off-target {mean_off_target:.2f} > {MAX_OFF_TARGET}")
    if worst_duplicates > MAX_DUPLICATES:
        misses.append(f"duplicates {worst_duplicates:.2f} > {MAX_DUPLICATES}")
    if mean_city_recall < MIN_CITY_RECALL:
        misses.append(f"city recall {mean_city_recall:.2f} < {MIN_CITY_RECALL}")
    if worst_off_province > MAX_OFF_PROVINCE:
        misses.append(f"off-province {worst_off_province:.2f} > {MAX_OFF_PROVINCE}")
    return misses


def french_coverage(cases: list[Case], scores: list[Scores]) -> float:
    """Share of francophone or bilingual cases whose plan has at least one French term."""
    expected = [s.french for c, s in zip(cases, scores, strict=True) if c.french]
    return sum(expected) / len(expected) if expected else 1.0


async def replay(case: Case, recording: Recording) -> SearchPlan:
    outputs = [recording.draft.model_dump_json(), recording.verdict.model_dump_json()]
    return await plan_with_model(
        case.niche, case.region, model=ReplayModel(outputs), max_queries=MAX_QUERIES
    )


def load_recording(case: Case) -> Recording:
    return Recording.model_validate_json((RECORDED_DIR / f"{case.id}.json").read_text("utf-8"))


async def record(cases: list[Case]) -> list[Recording]:
    """Ask the live model for every case; a case that yields no plan fails the whole recording."""
    model = build_model(get_settings())
    recordings = []
    for case in cases:
        draft, verdict, _ = await run_agents(case.niche, case.region, model=model)
        recording = Recording(draft=draft, verdict=verdict)
        await replay(case, recording)
        recordings.append(recording)
    return recordings


def save(cases: list[Case], recordings: list[Recording]) -> None:
    for case, recording in zip(cases, recordings, strict=True):
        text = recording.model_dump_json(indent=2, ensure_ascii=False) + "\n"
        (RECORDED_DIR / f"{case.id}.json").write_text(text, encoding="utf-8")


async def evaluate(cases: list[Case]) -> tuple[list[Scores], list[str]]:
    """Scores for the cases that planned, and a miss for each that did not."""
    scored, misses = [], []
    for case in cases:
        try:
            plan = await replay(case, load_recording(case))
        except PlanningError as exc:
            misses.append(f"{case.id}: {exc}")
            continue
        scored.append(score(case, plan))
    return scored, misses


def report(cases: list[Case], scores: list[Scores]) -> str:
    lines = [f"{'case':32} recall  off-target  duplicates  cities  off-province  french"]
    for case, s in zip(cases, scores, strict=True):
        lines.append(
            f"{case.id:32} {s.recall:6.2f}  {s.off_target:10.2f}  {s.duplicates:10.2f}  "
            f"{s.city_recall:6.2f}  {s.off_province:12.2f}  {'yes' if s.french else 'no'}"
        )
    lines.append(f"French coverage (francophone cases): {french_coverage(cases, scores):.2f}")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="re-record with the live LLM first")
    args = parser.parse_args(argv)
    cases = load_cases()
    if args.live:
        try:
            recordings = asyncio.run(record(cases))
        except PlanningError as exc:
            sys.stderr.write(f"FAIL live recording, recordings left unchanged: {exc}\n")
            return 1
        save(cases, recordings)
    scores, misses = asyncio.run(evaluate(cases))
    if len(scores) == len(cases):
        sys.stdout.write(report(cases, scores))
        misses = failures(scores)
    for miss in misses:
        sys.stderr.write(f"FAIL {miss}\n")
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
