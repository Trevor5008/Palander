from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/palander"

    @field_validator("database_url", mode="before")
    @classmethod
    def use_psycopg2_driver(cls, value: str) -> str:
        if isinstance(value, str) and value.startswith("postgresql://"):
            return "postgresql+psycopg2://" + value.removeprefix("postgresql://")
        return value
    cors_origins: str = "http://localhost:5173"
    jwt_secret: str = "dev-compose-secret-change-me-32chars-min"
    jwt_expire_minutes: int = 60 * 24 * 7
    auth_cookie_name: str = "palander_session"
    auth_cookie_secure: bool = False
    auth_cookie_samesite: str = "lax"
    schedule_parser_base_url: str | None = None
    schedule_parser_api_key: str | None = None
    schedule_parser_model: str | None = None

    gemini_api_key: str | None = None
    agent_chat_model: str = "gemini-3.8-flash"
    agent_context_horizon_days: int = 14
    agent_context_lookback_days: int = 7
    agent_context_timezone: str = "America/New_York"

    embedding_model: str = "gemini-embedding-001"
    embedding_dimensions: int = 768
    embedding_use_gemini: bool = True

    palander_service_token: str | None = None
    palander_service_user_id: int | None = None

    allow_signup: bool = False
    signup_invite_token: str | None = None

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
