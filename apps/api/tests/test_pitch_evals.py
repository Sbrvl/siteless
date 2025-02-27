import pytest
import run_pitch_evals
from run_pitch_evals import (
    Scores,
    checker_misses,
    evaluate,
    failures,
    load_cases,
    load_drafts,
    main,
    score,
)
from test_pitch_templates import facts

from siteless.models import Presence
from siteless.pitch.facts import SUPPORTED_LANGUAGES, PitchText

PASS = Scores(no_invented=True, names_place=True, within_length=True, no_placeholder=True)


def test_the_set_has_twenty_cases_or_more_across_languages_and_presences() -> None:
    cases = load_cases()
    assert len(cases) >= 20
    assert len({case.id for case in cases}) == len(cases)
    assert sum("'" in case.facts.name for case in cases) >= 3
    assert set(SUPPORTED_LANGUAGES) <= {case.language for case in cases}
    assert {case.facts.presence for case in cases} == {Presence.NONE, Presence.SOCIAL_ONLY}
    assert {case.facts.source for case in cases} == {"serper", "osm"}


def test_every_check_must_hold_for_every_pitch() -> None:
    assert failures([PASS] * 39) == []
    invented = PASS.model_copy(update={"no_invented": False})
    assert failures([PASS] * 39 + [invented]) == ["no invented facts 0.97 < 1.0"]


def test_usefulness_is_scored_only_when_judged() -> None:
    judged = [PASS.model_copy(update={"usefulness": 0.7})] * 2
    assert failures(judged) == ["usefulness 0.70 < 0.8"]


def test_a_pitch_with_an_invented_award_fails_the_score() -> None:
    pitch = PitchText(
        subject="A website for Plomberie Laurier",
        body="Plomberie Laurier, Laval's award-winning plumber.",
    )
    scores = score(pitch, facts(), "email", "en")
    assert not scores.no_invented
    assert scores.names_place


def test_the_offline_run_passes_on_the_templates(capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == 0
    assert capsys.readouterr().out.count("template") == 2 * len(load_cases())


def test_the_offline_run_fails_when_a_threshold_is_missed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        run_pitch_evals, "score", lambda *_: PASS.model_copy(update={"within_length": False})
    )
    assert main([]) == 1


def test_the_offline_run_also_scores_the_checker_on_hand_written_drafts() -> None:
    honest, invented = load_drafts()
    assert checker_misses(honest, invented) == []
    assert checker_misses([], honest[:1]) == [f"invented draft {honest[0].id} passed"]
    rejected = checker_misses(invented[:1], [])
    assert rejected[0].startswith(f"honest draft {invented[0].id} rejected")


def test_a_live_run_gates_the_fallback_rate_and_checks_raw_drafts_at_its_level() -> None:
    accepted = PASS.model_copy(update={"fallback": False})
    fell_back = PASS.model_copy(update={"fallback": True, "no_invented": False})
    assert failures([accepted] * 8 + [fell_back] * 2) == []
    assert failures([accepted] * 3 + [fell_back]) == [
        "no invented facts 0.75 < 0.8",
        "fallback rate 0.25 > 0.2",
    ]


async def test_the_live_run_scores_the_raw_model_draft_not_the_template() -> None:
    from test_pitch_drafting import INVENTED as LYING_DRAFT
    from test_pitch_drafting import ScriptedModel

    [case] = [c for c in load_cases() if c.id == "electrician-calgary-en"]
    lying = LYING_DRAFT.model_copy(
        update={"body": "Prairie Spark Electric in Calgary, award-winning since 1998."}
    )
    model = ScriptedModel(lying, lying, lying, lying)
    [(_, text, email), (_, _, call)] = await evaluate([case], model=model, judge_model=None)
    assert text.body == lying.body
    assert (email.fallback, email.no_invented) == (True, False)
    assert call.fallback is True
