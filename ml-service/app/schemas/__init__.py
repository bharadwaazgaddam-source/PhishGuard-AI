"""Pydantic request and response schemas."""

from app.schemas.health import HealthResponse
from app.schemas.predict import PredictRequest, PredictResponse

__all__ = ["HealthResponse", "PredictRequest", "PredictResponse"]
