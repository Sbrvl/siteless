from pathlib import Path

import pytest
import run_evals
from run_evals import (
    Case,
    Recording,
    Scores,
    duplicate_rate,
    failures,
    french_coverage,
    load_cases,
    load_recording,
    main,
    off_province_rate,
    off_target_rate,
    recall,
)

from siteless import planner
from siteless.planner import City, CriticVerdict, PlannerDraft, PlanningError, TokenUsage


def scores(
    recall: float = 1.0,
    off_target: float = 0.0,
    duplicates: float = 0.0,
    city_recall: float = 1.0,
    off_province: float = 0.0,
) -> Scores:
    return Scores(
        recall=recall,
        off_target=off_target,
        duplicates=duplicates,
        city_recall=city_recall,
        off_province=off_province,
        french=True,
    )


def test_recall_counts_concepts_covered_by_any_alternative_ignoring_accents() -> None:
    terms = ["Débouchage de drain", "plombier"]

    assert recall(terms, [["plombier"], ["drain", "debouch"], ["chauffe-eau"]]) == pytest.approx(
        2 / 3
    )


def test_off_target_rate_is_the_share_of_terms_hitting_a_banned_substring() -> None:
    terms = ["plumber", "Home Depot", "plombier", "HVAC contractor"]

    assert off_target_rate(terms, ["home depot", "hvac"]) == 0.5


def test_duplicate_rate_catches_plural_accent_and_word_order_variants() -> None:
    assert duplicate_rate(["plombier", "Plombiers"]) == 0.5
    assert duplicate_rate(["rénovation cuisine", "cuisine renovation"]) == 0.5
    assert duplicate_rate(["plumber", "plombier", "emergency plumber"]) == 0.0


def test_failures_name_each_missed_threshold() -> None:
    assert failures([scores(), scores()]) == []
    bad = scores(recall=0.5, off_target=0.3, duplicates=0.2, city_recall=0.5, off_province=0.5)
    misses = failures([bad, scores()])

    assert [m.split(" 0")[0] for m in misses] == [
        "recall",
        "off-target",
        "duplicates",
        "city recall",
        "off-province",
    ]


def test_off_province_rate_ignores_case_and_spaces() -> None:
    assert off_province_rate(["QC", " qc", "ON", "ON"], "QC") == 0.5
    assert off_province_rate([], "QC") == 0.0


def test_french_coverage_only_counts_francophone_cases() -> None:
    def case(french: bool) -> Case:
        return Case(
            id="x",
            niche="n",
            region="r",
            province="QC",
            cities=[],
            french=french,
            must_include=[],
            must_exclude=[],
        )

    no_french = scores().model_copy(update={"french": False})

    assert french_coverage([case(True), case(False)], [scores(), no_french]) == 1.0
    assert french_coverage([case(True), case(True)], [scores(), no_french]) == 0.5


def test_dataset_has_twelve_cases_mixing_languages_and_regions() -> None:
    cases = load_cases()

    assert len(cases) == 12
    assert len({c.id for c in cases}) == 12
    assert sum(c.french for c in cases) >= 6
    assert all(c.must_include and c.must_exclude and c.cities for c in cases)
    assert {c.province for c in cases} >= {"QC", "ON", "AB", "BC", "MB", "NB"}


def test_recorded_plans_pass_the_thresholds() -> None:
    assert main([]) == 0


def test_the_gate_runs_the_planner_and_fails_when_the_critic_is_ignored(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(planner, "_kept_terms", lambda proposed, kept: proposed)

    assert main([]) == 1


def test_the_gate_fails_plans_in_the_wrong_place(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        planner, "_usable_cities", lambda cities: [City(name="Toronto", region="ON")]
    )

    assert main([]) == 1


def test_a_case_without_any_query_fails_by_name(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def nothing_kept(case: Case) -> Recording:
        recording = load_recording(case)
        return recording.model_copy(update={"verdict": CriticVerdict(kept=[], dropped=[])})

    monkeypatch.setattr(run_evals, "load_recording", nothing_kept)

    assert main([]) == 1
    assert "plumber-montreal: The planner found no usable search terms" in capsys.readouterr().err


def live_agents(fail_on: str | None) -> object:
    """A stand-in live model that answers with the committed recordings, or fails on one niche."""
    recordings = {case.niche: load_recording(case) for case in load_cases()}

    async def run_agents(
        niche: str, region: str, *, model: object
    ) -> tuple[PlannerDraft, CriticVerdict, TokenUsage]:
        if niche == fail_on:
            msg = "The planning model failed"
            raise PlanningError(msg)
        recording = recordings[niche]
        return recording.draft, recording.verdict, TokenUsage()

    return run_agents


@pytest.mark.parametrize(("fail_on", "written", "exit_code"), [("roofer", 0, 1), (None, 12, 0)])
def test_live_replaces_the_recordings_only_when_every_case_succeeds(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    fail_on: str | None,
    written: int,
    exit_code: int,
) -> None:
    monkeypatch.setattr(run_evals, "run_agents", live_agents(fail_on))
    monkeypatch.setattr(run_evals, "RECORDED_DIR", tmp_path)
    monkeypatch.setattr(run_evals, "build_model", lambda settings: None)

    assert main(["--live"]) == exit_code
    assert len(list(tmp_path.glob("*.json"))) == written
