"""Runtime configuration, validated once at startup."""

from functools import cache
from typing import Self

from pydantic import PositiveFloat, PositiveInt, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})
MIN_TOKEN_LENGTH = 32


class Settings(BaseSettings):
    """Every setting maps to an upper-case environment variable of the same name."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    serper_api_key: SecretStr | None = None
    llm_api_key: SecretStr | None = None
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-5-mini"

    database_url: str = "postgresql://siteless:siteless@localhost:5432/siteless"

    api_host: str = "127.0.0.1"
    api_port: PositiveInt = 8000
    api_token: SecretStr | None = None
    web_origin: str = "http://localhost:3000"

    run_max_queries: PositiveInt = 150
    run_max_usd: PositiveFloat = 1.00
    serper_rps: PositiveFloat = 5.0

    @property
    def demo_mode(self) -> bool:
        """Without a Serper key, runs replay recorded fixtures and spend nothing."""
        return self.serper_api_key is None

    @field_validator("api_token")
    @classmethod
    def _token_is_long_enough(cls, token: SecretStr | None) -> SecretStr | None:
        if token is not None and len(token.get_secret_value()) < MIN_TOKEN_LENGTH:
            msg = f"API_TOKEN must be at least {MIN_TOKEN_LENGTH} characters"
            raise ValueError(msg)
        return token

    @model_validator(mode="after")
    def _exposed_api_needs_token(self) -> Self:
        if self.api_host not in LOCAL_HOSTS and self.api_token is None:
            msg = (
                f"API_HOST={self.api_host} exposes the API beyond this machine; "
                "set API_TOKEN to a random string of at least 32 characters"
            )
            raise ValueError(msg)
        return self


@cache
def get_settings() -> Settings:
    return Settings()
