"""Shared Pydantic schemas for deterministic passive security analyzers and internal endpoints."""

from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator

from app.schemas.predict import PredictResponse


class RiskIndicator(BaseModel):
    """Structured passive risk signal emitted by an analyzer."""

    id: str
    severity: Literal["info", "low", "medium", "high"]
    title: str
    evidence: str
    explanation: str


class AnalyzerResult(BaseModel):
    """Consistent output contract shared across all passive analyzers."""

    analyzer: str
    status: Literal["ok", "invalid", "error"]
    risk_indicators: list[RiskIndicator] = Field(default_factory=list)
    summary: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class AnalyzeUrlRequest(BaseModel):
    """Plain URL string input for passive structural analysis + optional ML prediction."""

    url: str = Field(..., min_length=1, max_length=2048)

    @field_validator("url")
    @classmethod
    def validate_not_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("URL must not be blank.")
        return stripped


class UrlAnalysisItem(BaseModel):
    """Per-URL structural analysis and optional ML classification."""

    defanged_url: str
    url_analysis: AnalyzerResult
    ml_available: bool
    ml_prediction: PredictResponse | None = None


class AnalyzeUrlResponse(BaseModel):
    """Internal response for URL structural + ML inspection."""

    status: Literal["ok", "invalid"]
    url_analysis: AnalyzerResult
    ml_available: bool
    ml_prediction: PredictResponse | None = None


class AnalyzeTextRequest(BaseModel):
    """Plain email text/headers input for passive inspection."""

    subject: str | None = Field(default=None, max_length=500)
    sender: str | None = Field(default=None, max_length=320)
    body: str = Field(..., min_length=1, max_length=50000)
    raw_headers: str | None = Field(default=None, max_length=50000)

    @field_validator("body")
    @classmethod
    def validate_body_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Email body must not be blank.")
        return value


class AnalyzeEmailResponse(BaseModel):
    """Internal response for `.eml` or text email inspection (at most 5 URLs analyzed)."""

    status: Literal["ok", "invalid", "error"]
    mime_analysis: AnalyzerResult | None = None
    auth_analysis: AnalyzerResult
    url_analyses: list[UrlAnalysisItem] = Field(default_factory=list)
    total_urls_detected: int = 0
    urls_analyzed_count: int = 0
    ml_available: bool = False
