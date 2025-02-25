import pytest
import run_pitch_evals
from run_pitch_evals import Scores, checker_misses, failures, load_cases, load_drafts, main, score
from test_pitch_templates import facts

from siteless.models import Presence
from siteless.pitch.facts import SUPPORTED_LANGUAGES, Pitch

PASS = Scores(no_invented=True, names_place=True, within_length=True, no_placeholder=True)


def test_the_set_has_twenty_cases_across_languages_and_presences() -> None:
    cases = load_cases()
    assert len(cases) == 20
    assert len({case.id for case in cases}) == 20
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
    pitch = Pitch(
        subject="A website for Plomberie Laurier",
        body="Plomberie Laurier, Laval's award-winning plumber.",
        channel="email",
        language="en",
        drafter="llm",
    )
    scores = score(pitch, facts())
    assert not scores.no_invented
    assert scores.names_place


def test_the_offline_run_passes_on_the_templates(capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == 0
    assert capsys.readouterr().out.count("template") == 40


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
