"""Validated configuration for the PhishGuard-AI ML & Inspection Service."""

from pathlib import Path
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ML_SERVICE_ROOT = Path(__file__).resolve().parent.parent

_WEAK_KEY_MARKERS = (
    "replace_with",
    "changeme",
    "default",
    "insecure",
)


class Settings(BaseSettings):
    """Pydantic settings loaded from environment variables or local `.env`."""

    model_config = SettingsConfigDict(
        env_file=str(ML_SERVICE_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = Field(default="development", alias="APP_ENV")
    host: str = Field(default="127.0.0.1", alias="HOST")
    port: int = Field(default=8000, ge=1, le=65535, alias="PORT")
    internal_api_key: str = Field(..., alias="INTERNAL_API_KEY")
    model_path: str = Field(
        default="artifacts/phishing_pipeline.joblib",
        alias="MODEL_PATH",
    )
    max_url_length: int = Field(default=2048, ge=16, le=16384, alias="MAX_URL_LENGTH")
    max_text_length: int = Field(default=50000, ge=100, alias="MAX_TEXT_LENGTH")

    @field_validator("internal_api_key")
    @classmethod
    def validate_internal_api_key(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 16:
            raise ValueError("INTERNAL_API_KEY must be at least 16 characters.")
        lower = cleaned.lower()
        if any(marker in lower for marker in _WEAK_KEY_MARKERS):
            raise ValueError("INTERNAL_API_KEY must not use a placeholder or weak value.")
        return cleaned

    @field_validator("model_path")
    @classmethod
    def validate_model_path(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("MODEL_PATH must not be empty.")
        return cleaned

    def resolved_model_path(self) -> Path:
        """Resolve MODEL_PATH safely relative to `ml-service/` when relative."""
        candidate = Path(self.model_path)
        if candidate.is_absolute():
            return candidate
        return (ML_SERVICE_ROOT / candidate).resolve()


def load_settings() -> Settings:
    """Load and validate service settings from environment."""
    return Settings()
