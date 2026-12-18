"""Shared Pydantic schemas for deterministic passive security analyzers."""

from typing import Any, Literal
from pydantic import BaseModel, Field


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
