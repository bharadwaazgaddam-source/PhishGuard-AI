"""Health endpoint response schema."""

from typing import Any
from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Safe service and model availability status (never exposes secrets or paths)."""

    status: str
    service: str = "phishguard-ai-ml-service"
    model_available: bool
    model_version: str | None = None
    model_metadata: dict[str, Any] | None = None
