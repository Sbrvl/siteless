from pathlib import Path

import pytest
import run_evals
from run_evals import (
    Case,
    Recording,
    Scores,
    duplicate_rate,
    failures,
    languages_match,
    load_cases,
    load_recording,
    main,
    off_province_rate,
    off_target_rate,
    recall,
)

from siteless import deterministic_planner, planner
from siteless.gazetteer import resolve
from siteless.models import Area
from siteless.planner import (
    City,
    CriticVerdict,
    Dropped,
    PlannerDraft,
    PlanningError,
    Term,
    TokenUsage,
    Where,
)


def scores(
    recall: float = 1.0,
    off_target: float = 0.0,
    duplicates: float = 0.0,
    city_recall: float = 1.0,
    off_province: float = 0.0,
    country: bool = True,
    languages: bool = True,
    category: bool = True,
) -> Scores:
    return Scores(
        recall=recall,
        off_target=off_target,
        duplicates=duplicates,
        city_recall=city_recall,
        off_province=off_province,
        country=country,
        languages=languages,
        category=category,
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
    bad = scores(
        recall=0.5,
        off_target=0.3,
        duplicates=0.2,
        city_recall=0.5,
        off_province=0.5,
        country=False,
        languages=False,
        category=False,
    )
    misses = failures([bad, scores()])

    assert [m.split(" 0")[0] for m in misses] == [
        "recall",
        "off-target",
        "duplicates",
        "city recall",
        "off-province",
        "country accuracy",
        "language accuracy",
        "category accuracy",
    ]


def test_one_wrong_language_in_ten_cases_still_passes_but_one_wrong_country_fails() -> None:
    assert failures([scores(languages=False), *[scores()] * 9]) == []
    assert failures([scores(country=False), *[scores()] * 9]) == ["country accuracy 0.90 < 1.0"]


def test_off_province_rate_ignores_case_and_spaces() -> None:
    assert off_province_rate(["QC", " qc", "ON", "ON"], "QC") == 0.5
    assert off_province_rate([], "QC") == 0.0
    assert off_province_rate(["Brandenburg", ""], None) == 0.0


def test_languages_must_all_appear_and_extras_must_be_optional() -> None:
    case = Case(
        id="x",
        niche="n",
        region="r",
        country="CA",
        cities=[],
        languages=["en"],
        optional_languages=["fr"],
        must_include=[],
        must_exclude=[],
    )

    assert languages_match({"en"}, case)
    assert languages_match({"en", "fr"}, case)
    assert not languages_match({"fr"}, case)
    assert not languages_match({"en", "es"}, case)


def test_dataset_spans_continents_countries_and_languages() -> None:
    everything = load_cases()
    cases = [c for c in everything if not c.refuses]

    assert len(everything) == 30
    assert len({c.id for c in everything}) == len(everything)
    assert [c.id for c in everything if c.refuses] == ["plumber-springfield", "plumber-open-sea"]
    assert all(c.must_include and c.must_exclude and c.cities and c.languages for c in cases)
    assert {c.province for c in cases if c.country == "CA"} >= {"QC", "ON", "AB", "BC", "MB", "NB"}
    assert {c.country for c in cases} >= {"CA", "FR", "GB", "MX", "JP", "NG", "BR", "DE", "AU"}
    assert {lang for c in cases for lang in c.languages} >= {"en", "fr", "es", "pt", "de", "ja"}
    assert sum(c.country != "CA" for c in cases) >= 8


def test_recorded_plans_pass_the_thresholds() -> None:
    assert main([]) == 0


def test_the_deterministic_planner_passes_its_thresholds() -> None:
    assert main(["--planner", "deterministic"]) == 0


def test_the_deterministic_gate_fails_when_languages_are_wrong(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(deterministic_planner, "plan_languages", lambda country, admin1: ["en"])

    assert main(["--planner", "deterministic"]) == 1


def test_the_deterministic_gate_fails_when_neighbours_cross_into_another_province(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(resolve, "CITY_STATE_SHARE", 0.0)

    assert main(["--planner", "deterministic"]) == 1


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


def test_the_gate_fails_plans_in_the_wrong_country(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(planner, "_country", lambda code, region: "US")

    assert main([]) == 1


def test_the_gate_fails_plans_in_the_wrong_language(monkeypatch: pytest.MonkeyPatch) -> None:
    def english_only(terms: list[Term]) -> tuple[list[Term], list[Dropped]]:
        return [Term(text=t.text, language="en") for t in terms], []

    monkeypatch.setattr(planner, "_within_languages", english_only)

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


def test_an_ambiguous_place_planned_in_one_country_fails_by_name(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(planner, "_country", lambda code, region: "US")

    assert main([]) == 1
    assert "plumber-springfield: planned 'Springfield' in US" in capsys.readouterr().err


def test_the_gate_fails_plans_without_an_english_niche(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def untranslated(case: Case) -> Recording:
        recording = load_recording(case)
        draft = recording.draft.model_copy(update={"niche_en": case.niche})
        return recording.model_copy(update={"draft": draft})

    monkeypatch.setattr(run_evals, "load_recording", untranslated)

    assert main([]) == 1
    assert "category accuracy" in capsys.readouterr().err


def live_agents(fail_on: str | None) -> object:
    """A stand-in live model that answers with the committed recordings, or fails on one niche."""
    recordings = {(case.niche, case.where): load_recording(case) for case in load_cases()}

    async def run_agents(
        niche: str, where: Where, *, model: object
    ) -> tuple[PlannerDraft, CriticVerdict, TokenUsage]:
        if niche == fail_on:
            msg = "The planning model failed"
            raise PlanningError(msg)
        recording = recordings[niche, where]
        return recording.draft, recording.verdict, TokenUsage()

    return run_agents


@pytest.mark.parametrize(("fail_on", "written", "exit_code"), [("roofer", 0, 1), (None, 30, 0)])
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


def test_area_cases_cover_districts_wards_suburbs_and_towns_worldwide() -> None:
    areas = [c for c in load_cases() if c.area is not None and not c.refuses]

    assert len(areas) >= 6
    assert {c.country for c in areas} >= {"PT", "JP", "DE", "CA", "US", "AU"}
    assert all(len(c.cities) == 1 and c.languages and c.must_include for c in areas)


def test_a_case_needs_exactly_one_place() -> None:
    with pytest.raises(ValueError, match="exactly one of region and area"):
        Case(id="x", niche="plumber")
    with pytest.raises(ValueError, match="exactly one of region and area"):
        Case(id="x", niche="plumber", region="Laval", area=Area(lat=45.6, lng=-73.7, radius_km=3))


def test_the_gate_fails_area_plans_that_misname_the_area(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def misnamed(case: Case) -> Recording:
        recording = load_recording(case)
        if case.area is None:
            return recording
        draft = recording.draft.model_copy(update={"cities": [City(name="Somewhere", region="")]})
        return recording.model_copy(update={"draft": draft})

    monkeypatch.setattr(run_evals, "load_recording", misnamed)

    assert main([]) == 1
    assert "city recall" in capsys.readouterr().err
