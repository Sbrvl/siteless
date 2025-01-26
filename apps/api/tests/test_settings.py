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


def test_demo_mode_without_serper_key() -> None:
    assert make().demo_mode is True


def test_live_mode_with_serper_key() -> None:
    assert make(serper_api_key="sk").demo_mode is False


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


def test_env_example_starts_in_demo_mode() -> None:
    settings = Settings(_env_file=ENV_EXAMPLE)
    assert settings.demo_mode is True
    assert settings.api_token is None


def test_blank_secrets_count_as_absent() -> None:
    settings = make(serper_api_key="  ", api_token="")
    assert settings.demo_mode is True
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
