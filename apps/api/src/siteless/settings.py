"""Runtime configuration, validated once at startup."""

from functools import cache
from typing import Literal, Self

from pydantic import (
    AnyHttpUrl,
    PositiveFloat,
    PositiveInt,
    SecretStr,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})
SECRET_FIELDS = ("serper_api_key", "llm_api_key", "api_token")
MIN_TOKEN_LENGTH = 32


class Settings(BaseSettings):
    """Every setting maps to an upper-case environment variable of the same name."""

    # Later files win: the repository root .env, then one next to the working directory.
    model_config = SettingsConfigDict(
        env_file=("../../.env", ".env"), env_ignore_empty=True, extra="ignore"
    )

    serper_api_key: SecretStr | None = None
    llm_api_key: SecretStr | None = None
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-5-mini"
    # llm plans with the model, deterministic with the bundled gazetteer and trade dictionary
    # (free, decision D24); auto picks llm when LLM_API_KEY is set.
    planner: Literal["auto", "llm", "deterministic"] = "auto"

    database_url: str = "postgresql://siteless:siteless@localhost:5432/siteless"

    api_host: str = "127.0.0.1"
    api_port: PositiveInt = 8000
    api_token: SecretStr | None = None
    # Base of the links the MCP server hands out, for when clients reach the API another way.
    api_public_url: AnyHttpUrl | None = None
    web_origin: str = "http://localhost:3000"
    # Set only inside Docker Compose, which publishes ports on the host's loopback address.
    api_private_network: bool = False

    run_max_queries: PositiveInt = 150
    run_max_usd: PositiveFloat = 1.00
    serper_rps: PositiveFloat = 5.0

    log_json: bool = False

    @property
    def demo_mode(self) -> bool:
        """Without a Serper key, runs replay recorded fixtures and spend nothing."""
        return self.serper_api_key is None

    @property
    def planner_kind(self) -> Literal["llm", "deterministic"]:
        """The planner live runs use."""
        if self.planner == "auto":
            return "llm" if self.llm_api_key is not None else "deterministic"
        return self.planner

    @field_validator(*SECRET_FIELDS, mode="before")
    @classmethod
    def _blank_secret_is_absent(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("api_host")
    @classmethod
    def _normalise_host(cls, host: str) -> str:
        return host.strip().strip("[]").lower()

    @field_validator("api_token")
    @classmethod
    def _token_is_long_enough(cls, token: SecretStr | None) -> SecretStr | None:
        if token is not None and len(token.get_secret_value()) < MIN_TOKEN_LENGTH:
            msg = f"API_TOKEN must be at least {MIN_TOKEN_LENGTH} characters"
            raise ValueError(msg)
        return token

    @model_validator(mode="after")
    def _llm_planner_needs_key(self) -> Self:
        if self.planner == "llm" and self.llm_api_key is None:
            msg = "PLANNER=llm needs LLM_API_KEY; set it, or use PLANNER=auto to plan for free"
            raise ValueError(msg)
        return self

    @model_validator(mode="after")
    def _exposed_api_needs_token(self) -> Self:
        exposed = self.api_host not in LOCAL_HOSTS and not self.api_private_network
        if exposed and self.api_token is None:
            msg = (
                f"API_HOST={self.api_host} exposes the API beyond this machine; "
                "set API_TOKEN to a random string of at least 32 characters"
            )
            raise ValueError(msg)
        return self


@cache
def get_settings() -> Settings:
    return Settings()
