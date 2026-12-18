"""Prediction endpoint request and response schemas."""

from pydantic import BaseModel, Field, field_validator


class PredictRequest(BaseModel):
    """Plain URL string input for passive ML classification."""

    url: str = Field(..., min_length=1, max_length=2048)

    @field_validator("url")
    @classmethod
    def validate_url_not_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("URL must not be blank.")
        return stripped


class PredictResponse(BaseModel):
    """Deterministic ML classification response (not a complete security verdict)."""

    predicted_label: str
    confidence: float | None = None
    class_probabilities: dict[str, float] | None = None
    model_version: str
    is_ml_classification_only: bool = True
    disclaimer: str = (
        "ML URL string classification only — not a complete security verdict. "
        "Combine with deterministic analyzers and human review."
    )
