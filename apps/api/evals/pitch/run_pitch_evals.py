"""Score pitches against 20 synthetic places; exit non-zero when a threshold is missed.

Offline (default, what CI runs) scores the free template pitches, email and call, for every
case, and runs the checker over hand-written drafts: every honest one must pass and every
invented one must be caught. `--live` drafts the cases with the configured LLM (LLM_API_KEY,
LLM_BASE_URL, LLM_MODEL) as PITCH_DRAFTER=llm would, scores each raw model draft before any
template fallback, gates the fallback rate, and asks the model to judge how useful each accepted
draft is to a freelancer (decision D23).
"""

import argparse
import asyncio
import json
import sys
from pathlib import Path

import yaml
from agents import Agent, Model, RunConfig, Runner
from agents.exceptions import AgentsException
from openai import OpenAIError
from pydantic import BaseModel, Field, TypeAdapter

from siteless.pitch.agent import UnsupportedDraftError, draft_with_model
from siteless.pitch.check import (
    missing_facts,
    placeholder_problems,
    problems,
    shape_problems,
    unsupported_claims,
)
from siteless.pitch.drafting import resolve_language
from siteless.pitch.facts import Channel, PitchFacts, PitchText
from siteless.pitch.templates import template_pitch
from siteless.planner import PlanningError, build_model
from siteless.settings import get_settings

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
# Live, the raw model drafts are scored before any fallback. A rejected draft is replaced by the
# template in the app, so the live gate is how often that happens; each check must then hold for
# at least as many raw drafts as were accepted.
MAX_FALLBACK = 0.2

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
    fallback: bool | None = Field(
        default=None,
        description="Live only: the model gave no usable draft, the app used the template",
    )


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


def score(pitch: PitchText, facts: PitchFacts, channel: Channel, language: str) -> Scores:
    text = "\n".join([pitch.subject, pitch.body, *pitch.talking_points])
    return Scores(
        no_invented=not unsupported_claims(text, facts, language),
        names_place=not missing_facts(pitch, facts),
        within_length=not shape_problems(pitch, channel),
        no_placeholder=not placeholder_problems(pitch),
    )


def failures(scores: list[Scores]) -> list[str]:
    """Threshold misses across every pitch; empty when the pitches pass."""
    live = [s.fallback for s in scores if s.fallback is not None]
    floor = 1 - MAX_FALLBACK if live else None
    rates = {
        "no invented facts": (sum(s.no_invented for s in scores), MIN_NO_INVENTED),
        "names the business and city": (sum(s.names_place for s in scores), MIN_NAMES_PLACE),
        "within length": (sum(s.within_length for s in scores), MIN_WITHIN_LENGTH),
        "no placeholders": (sum(s.no_placeholder for s in scores), MIN_NO_PLACEHOLDER),
    }
    misses = [
        f"{name} {count / len(scores):.2f} < {floor or minimum}"
        for name, (count, minimum) in rates.items()
        if count / len(scores) < (floor or minimum)
    ]
    if live and sum(live) / len(live) > MAX_FALLBACK:
        misses.append(f"fallback rate {sum(live) / len(live):.2f} > {MAX_FALLBACK}")
    judged = [s.usefulness for s in scores if s.usefulness is not None]
    if judged and sum(judged) / len(judged) < MIN_USEFULNESS:
        misses.append(f"usefulness {sum(judged) / len(judged):.2f} < {MIN_USEFULNESS}")
    return misses


async def draft(case: Case, channel: Channel, model: Model | None) -> tuple[PitchText, Scores]:
    """The template, or the raw model draft before any fallback, scored."""
    language, _ = resolve_language(case.language, None)
    if model is None:
        pitch = template_pitch(case.facts, channel, language)
        return pitch, score(pitch, case.facts, channel, language)
    try:
        accepted = await draft_with_model(case.facts, channel, language, model=model)
    except UnsupportedDraftError as exc:
        rejected = score(exc.draft, case.facts, channel, language)
        return exc.draft, rejected.model_copy(update={"fallback": True})
    return accepted, score(accepted, case.facts, channel, language).model_copy(
        update={"fallback": False}
    )


async def judge(pitch: PitchText, facts: PitchFacts, model: Model) -> float:
    judge_agent = Agent(name="pitch judge", instructions=JUDGE_INSTRUCTIONS, output_type=Judgement)
    request = {"facts": facts.model_dump(mode="json"), "pitch": pitch.model_dump(mode="json")}
    run_config = RunConfig(model=model, tracing_disabled=True)
    result = await Runner.run(
        judge_agent, json.dumps(request, ensure_ascii=False), run_config=run_config
    )
    judgement = result.final_output_as(Judgement, raise_if_incorrect_type=True)
    return min(1.0, max(0.0, judgement.score))


async def evaluate(
    cases: list[Case], *, model: Model | None, judge_model: Model | None
) -> list[tuple[str, PitchText, Scores]]:
    """Every case on both channels: templates without a model, raw model drafts with one."""
    results = []
    for case in cases:
        for channel in CHANNELS:
            pitch, scores = await draft(case, channel, model)
            if judge_model is not None and scores.fallback is False:
                scores.usefulness = await judge(pitch, case.facts, judge_model)
            results.append((f"{case.id}/{channel}", pitch, scores))
    return results


def report(results: list[tuple[str, PitchText, Scores]]) -> str:
    lines = [f"{'pitch':44} drafter   invented  names  length  placeholder  useful"]
    for label, _, s in results:
        useful = "-" if s.usefulness is None else f"{s.usefulness:.2f}"
        drafter = {None: "template", False: "llm", True: "fallback"}[s.fallback]
        lines.append(
            f"{label:44} {drafter:8}  {_mark(s.no_invented):>8}  {_mark(s.names_place):>5}"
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
        model = build_model(get_settings()) if args.live else None
        results = asyncio.run(evaluate(load_cases(), model=model, judge_model=model))
    except (PlanningError, AgentsException, OpenAIError) as exc:
        sys.stderr.write(f"FAIL {exc}\n")
        return 1
    sys.stdout.write(report(results))
    misses = failures([scores for _, _, scores in results]) + checker_misses(*load_drafts())
    for miss in misses:
        sys.stderr.write(f"FAIL {miss}\n")
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
