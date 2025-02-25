"""Score pitches against 20 synthetic places; exit non-zero when a threshold is missed.

Offline (default, what CI runs) scores the free template pitches, email and call, for every
case, and runs the checker over hand-written drafts: every honest one must pass and every
invented one must be caught. `--live` drafts the cases with the configured LLM (LLM_API_KEY,
LLM_BASE_URL, LLM_MODEL), as PITCH_DRAFTER=llm would, scores the final pitches with the same
checks, and asks the model to judge how useful each is to a freelancer (decision D23).
"""

import argparse
import asyncio
import json
import sys
from pathlib import Path

import yaml
from agents import Agent, Model, RunConfig, Runner
from pydantic import BaseModel, Field, TypeAdapter

from siteless.pitch.check import (
    missing_facts,
    placeholder_problems,
    problems,
    shape_problems,
    unsupported_claims,
)
from siteless.pitch.drafting import draft_pitch, resolve_language
from siteless.pitch.facts import Channel, Pitch, PitchFacts, PitchText
from siteless.planner import PlanningError, build_model
from siteless.settings import Settings, get_settings

CASES = Path(__file__).resolve().parent / "cases.yaml"
DRAFTS = Path(__file__).resolve().parent / "drafts.yaml"
CHANNELS: tuple[Channel, ...] = ("email", "call")
# A pitch that invents a fact, misses the name or city, runs long or leaves a placeholder is
# never acceptable (D23), so every one of these must hold for every pitch.
MIN_NO_INVENTED = 1.0
MIN_NAMES_PLACE = 1.0
MIN_WITHIN_LENGTH = 1.0
MIN_NO_PLACEHOLDER = 1.0
MIN_USEFULNESS = 0.8

JUDGE_INSTRUCTIONS = """\
You judge a cold outreach pitch a freelance web designer would send to, or say on a call with,
a small local business that has no website of its own. You get the business's facts and the
pitch. Score from 0 to 1 how useful it is: would the freelancer send it as is, is it clear,
polite, natural in its language, specific to this business, short, and does it end with one
clear next step. 1 is ready to send; 0.5 needs real rework; 0 is unusable.
"""


class Case(BaseModel):
    id: str
    language: str
    facts: PitchFacts


class Draft(BaseModel):
    """A hand-written draft: honest ones must pass the checker, invented ones must not."""

    id: str
    language: str
    facts: PitchFacts
    subject: str = ""
    body: str

    def text(self) -> PitchText:
        return PitchText(subject=self.subject, body=self.body)


class Scores(BaseModel):
    no_invented: bool
    names_place: bool
    within_length: bool
    no_placeholder: bool
    usefulness: float | None = None


class Judgement(BaseModel):
    score: float = Field(description="0 to 1")
    reason: str


def load_cases(path: Path = CASES) -> list[Case]:
    return TypeAdapter(list[Case]).validate_python(yaml.safe_load(path.read_text("utf-8")))


def load_drafts(path: Path = DRAFTS) -> tuple[list[Draft], list[Draft]]:
    """The honest and the invented drafts."""
    loaded = yaml.safe_load(path.read_text("utf-8"))
    drafts = TypeAdapter(list[Draft])
    return drafts.validate_python(loaded["honest"]), drafts.validate_python(loaded["invented"])


def checker_misses(honest: list[Draft], invented: list[Draft]) -> list[str]:
    """Honest drafts the checker rejects and invented ones it lets through."""
    rejected = [
        f"honest draft {d.id} rejected: {problems(d.text(), d.facts, 'email', d.language)}"
        for d in honest
        if problems(d.text(), d.facts, "email", d.language)
    ]
    missed = [
        f"invented draft {d.id} passed"
        for d in invented
        if not unsupported_claims(d.body, d.facts, d.language)
    ]
    return rejected + missed


def score(pitch: Pitch, facts: PitchFacts) -> Scores:
    text = "\n".join([pitch.subject, pitch.body, *pitch.talking_points])
    return Scores(
        no_invented=not unsupported_claims(text, facts, pitch.language),
        names_place=not missing_facts(pitch, facts),
        within_length=not shape_problems(pitch, pitch.channel),
        no_placeholder=not placeholder_problems(pitch),
    )


def failures(scores: list[Scores]) -> list[str]:
    """Threshold misses across every pitch; empty when the pitches pass."""
    rates = {
        "no invented facts": (sum(s.no_invented for s in scores), MIN_NO_INVENTED),
        "names the business and city": (sum(s.names_place for s in scores), MIN_NAMES_PLACE),
        "within length": (sum(s.within_length for s in scores), MIN_WITHIN_LENGTH),
        "no placeholders": (sum(s.no_placeholder for s in scores), MIN_NO_PLACEHOLDER),
    }
    misses = [
        f"{name} {count / len(scores):.2f} < {minimum}"
        for name, (count, minimum) in rates.items()
        if count / len(scores) < minimum
    ]
    judged = [s.usefulness for s in scores if s.usefulness is not None]
    if judged and sum(judged) / len(judged) < MIN_USEFULNESS:
        misses.append(f"usefulness {sum(judged) / len(judged):.2f} < {MIN_USEFULNESS}")
    return misses


async def draft(case: Case, channel: Channel, settings: Settings, model: Model | None) -> Pitch:
    language, _ = resolve_language(case.language, None)
    return await draft_pitch(case.facts, channel, language, settings=settings, model=model)


async def judge(pitch: Pitch, facts: PitchFacts, model: Model) -> float:
    judge_agent = Agent(name="pitch judge", instructions=JUDGE_INSTRUCTIONS, output_type=Judgement)
    request = {"facts": facts.model_dump(mode="json"), "pitch": pitch.model_dump(mode="json")}
    run_config = RunConfig(model=model, tracing_disabled=True)
    result = await Runner.run(
        judge_agent, json.dumps(request, ensure_ascii=False), run_config=run_config
    )
    judgement = result.final_output_as(Judgement, raise_if_incorrect_type=True)
    return min(1.0, max(0.0, judgement.score))


async def evaluate(cases: list[Case], *, live: bool) -> list[tuple[str, Pitch, Scores]]:
    settings = get_settings() if live else Settings(_env_file=None, pitch_drafter="template")
    model = build_model(settings) if live else None
    results = []
    for case in cases:
        for channel in CHANNELS:
            pitch = await draft(case, channel, settings, model)
            scores = score(pitch, case.facts)
            if model is not None:
                scores.usefulness = await judge(pitch, case.facts, model)
            results.append((f"{case.id}/{channel}", pitch, scores))
    return results


def report(results: list[tuple[str, Pitch, Scores]]) -> str:
    lines = [f"{'pitch':44} drafter   invented  names  length  placeholder  useful"]
    for label, pitch, s in results:
        useful = "-" if s.usefulness is None else f"{s.usefulness:.2f}"
        lines.append(
            f"{label:44} {pitch.drafter:8}  {_mark(s.no_invented):>8}  {_mark(s.names_place):>5}"
            f"  {_mark(s.within_length):>6}  {_mark(s.no_placeholder):>11}  {useful:>6}"
        )
    return "\n".join(lines) + "\n"


def _mark(ok: bool) -> str:
    return "ok" if ok else "FAIL"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="draft and judge with the live LLM")
    args = parser.parse_args(argv)
    try:
        results = asyncio.run(evaluate(load_cases(), live=args.live))
    except PlanningError as exc:
        sys.stderr.write(f"FAIL {exc}\n")
        return 1
    sys.stdout.write(report(results))
    misses = failures([scores for _, _, scores in results]) + checker_misses(*load_drafts())
    for miss in misses:
        sys.stderr.write(f"FAIL {miss}\n")
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
