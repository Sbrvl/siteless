from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from siteless.settings import Settings

TOKEN = "t" * 32
ENV_EXAMPLE = Path(__file__).parents[3] / ".env.example"


@pytest.fixture(autouse=True)
def clean_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep the developer's shell variables out of these tests."""
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)


def make(**overrides: Any) -> Settings:
    return Settings(_env_file=None, **overrides)


def test_no_keys_means_free_live_searches_not_demo() -> None:
    settings = make()
    assert settings.demo_mode is False
    assert (settings.planner_kind, settings.active_place_source) == ("deterministic", "osm")
    assert settings.paid_search is False


def test_demo_mode_only_when_chosen(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DEMO_MODE", "true")
    settings = make(serper_api_key="sk")
    assert settings.demo_mode is True
    assert (settings.active_place_source, settings.paid_search) == ("serper", False)


def test_non_local_host_requires_token() -> None:
    with pytest.raises(ValidationError, match="API_TOKEN"):
        make(api_host="0.0.0.0")


def test_non_local_host_with_token_is_allowed() -> None:
    assert make(api_host="0.0.0.0", api_token=TOKEN).api_host == "0.0.0.0"


def test_short_token_is_rejected() -> None:
    with pytest.raises(ValidationError, match="32"):
        make(api_token="short")


def test_secrets_are_not_in_repr() -> None:
    settings = make(serper_api_key="serper-secret", llm_api_key="llm-secret", api_token=TOKEN)
    text = repr(settings) + str(settings.model_dump())
    for secret in ("serper-secret", "llm-secret", TOKEN):
        assert secret not in text


def test_reads_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RUN_MAX_USD", "2.5")
    monkeypatch.setenv("LLM_MODEL", "some-model")
    settings = make()
    assert settings.run_max_usd == 2.5
    assert settings.llm_model == "some-model"


def test_caps_must_be_positive() -> None:
    with pytest.raises(ValidationError):
        make(run_max_queries=0)


def test_env_example_starts_free_and_live() -> None:
    settings = Settings(_env_file=ENV_EXAMPLE)
    assert settings.demo_mode is False
    assert (settings.planner_kind, settings.active_place_source) == ("deterministic", "osm")
    assert settings.api_token is None


def test_blank_secrets_count_as_absent() -> None:
    settings = make(serper_api_key="  ", api_token="")
    assert settings.active_place_source == "osm"
    assert settings.api_token is None


@pytest.mark.parametrize("host", ["LOCALHOST", "[::1]", " 127.0.0.1 "])
def test_local_host_spellings_need_no_token(host: str) -> None:
    assert make(api_host=host).api_host in {"localhost", "::1", "127.0.0.1"}


def test_private_network_allows_tokenless_bind() -> None:
    assert make(api_host="0.0.0.0", api_private_network=True).api_token is None


@pytest.mark.parametrize(
    ("overrides", "kind"),
    [
        ({}, "deterministic"),
        ({"llm_api_key": "sk"}, "llm"),
        ({"llm_api_key": "sk", "planner": "deterministic"}, "deterministic"),
        ({"llm_api_key": "sk", "planner": "llm"}, "llm"),
    ],
)
def test_auto_plans_with_the_model_only_when_it_has_a_key(
    overrides: dict[str, Any], kind: str
) -> None:
    assert make(**overrides).planner_kind == kind


def test_the_llm_planner_needs_its_key() -> None:
    with pytest.raises(ValidationError, match="PLANNER=llm needs LLM_API_KEY"):
        make(planner="llm")


@pytest.mark.parametrize(
    ("overrides", "source", "paid"),
    [
        ({}, "osm", False),
        ({"demo_mode": True}, "serper", False),  # demo mode replays recorded Serper responses
        ({"demo_mode": True, "serper_api_key": "sk"}, "serper", False),
        ({"llm_api_key": "lk"}, "osm", False),
        ({"llm_api_key": "lk", "serper_api_key": "sk"}, "serper", True),
        ({"serper_api_key": "sk"}, "serper", True),
        ({"place_source": "osm"}, "osm", False),
        ({"place_source": "osm", "serper_api_key": "sk"}, "osm", False),
        ({"place_source": "serper", "serper_api_key": "sk"}, "serper", True),
    ],
)
def test_place_source_selection(overrides: dict[str, Any], source: str, paid: bool) -> None:
    settings = make(**overrides)
    assert (settings.active_place_source, settings.paid_search) == (source, paid)


def test_serper_source_needs_its_key() -> None:
    with pytest.raises(ValidationError, match="SERPER_API_KEY"):
        make(place_source="serper")


def test_unknown_place_source_is_refused() -> None:
    with pytest.raises(ValidationError):
        make(place_source="bing")


def test_overpass_url_is_an_ordered_list_of_http_endpoints() -> None:
    assert len(make().overpass_url) >= 2
    assert all(str(url).startswith("https://") for url in make().overpass_url)
    urls = make(overpass_url=" https://a.test/api/interpreter , https://b.test/api/interpreter")
    assert [str(url) for url in urls.overpass_url] == [
        "https://a.test/api/interpreter",
        "https://b.test/api/interpreter",
    ]
    with pytest.raises(ValidationError):
        make(overpass_url="https://a.test/api/interpreter,ftp://example.org/api/interpreter")


def test_overpass_url_list_is_read_from_the_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OVERPASS_URL", "https://a.test/api/interpreter,https://b.test/x")
    assert len(make().overpass_url) == 2


@pytest.mark.parametrize(
    ("drafter", "key", "uses_llm"),
    [("auto", None, False), ("auto", "sk", True), ("template", "sk", False), ("llm", "sk", True)],
)
def test_pitches_use_the_llm_only_when_chosen_or_keyed(
    drafter: str, key: str | None, uses_llm: bool
) -> None:
    assert make(pitch_drafter=drafter, llm_api_key=key).pitch_uses_llm is uses_llm


@pytest.mark.parametrize("drafter", ["auto", "llm"])
def test_demo_mode_pitches_come_from_the_templates(drafter: str) -> None:
    assert make(demo_mode=True, pitch_drafter=drafter, llm_api_key="sk").pitch_uses_llm is False


def test_llm_pitch_drafter_needs_a_key() -> None:
    with pytest.raises(ValidationError, match="PITCH_DRAFTER=llm needs LLM_API_KEY"):
        make(pitch_drafter="llm")
