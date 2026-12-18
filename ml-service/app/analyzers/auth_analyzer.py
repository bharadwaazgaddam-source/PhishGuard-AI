"""Passive email authentication posture analyzer (header-only, no DNS lookups)."""

from __future__ import annotations

import re
from typing import Any, Iterable, Mapping

from app.schemas.analyzers import AnalyzerResult, RiskIndicator

_AUTH_MECHANISM_RE = re.compile(
    r"\b(spf|dkim|dmarc)\s*=\s*([a-zA-Z0-9_-]+)",
    re.IGNORECASE,
)

_KNOWN_STATUSES = frozenset({"pass", "fail", "softfail", "neutral", "none"})
_STATUS_PRIORITY = {
    "fail": 5,
    "softfail": 4,
    "none": 3,
    "neutral": 2,
    "pass": 1,
    "unavailable": 0,
}


def _collect_auth_headers(
    headers: Mapping[str, Any] | Iterable[tuple[str, str]] | None,
) -> list[str]:
    if headers is None:
        return []

    collected: list[str] = []
    if isinstance(headers, Mapping):
        for key, value in headers.items():
            if str(key).strip().lower() == "authentication-results":
                if isinstance(value, (list, tuple)):
                    collected.extend(str(item).strip() for item in value if str(item).strip())
                elif isinstance(value, str) and value.strip():
                    collected.append(value.strip())
    else:
        for item in headers:
            if not isinstance(item, (tuple, list)) or len(item) != 2:
                continue
            key, value = item
            if str(key).strip().lower() == "authentication-results" and isinstance(value, str):
                if value.strip():
                    collected.append(value.strip())
    return collected


def _normalize_status(raw_status: str) -> str:
    lowered = raw_status.strip().lower()
    if lowered in _KNOWN_STATUSES:
        return lowered
    if lowered in ("hardfail", "permerror"):
        return "fail"
    if lowered == "temperror":
        return "unavailable"
    return "unavailable"


def analyze_email_auth(
    headers: Mapping[str, Any] | Iterable[tuple[str, str]] | None,
) -> AnalyzerResult:
    """
    Inspect supplied `Authentication-Results` headers for SPF, DKIM, and DMARC posture.
    Never performs DNS lookups or independently verifies domain signatures.
    """
    auth_headers = _collect_auth_headers(headers)

    observed: dict[str, list[str]] = {
        "spf": [],
        "dkim": [],
        "dmarc": [],
    }

    for header_val in auth_headers:
        for mech, raw_status in _AUTH_MECHANISM_RE.findall(header_val):
            mech_key = mech.lower()
            normalized = _normalize_status(raw_status)
            observed[mech_key].append(normalized)

    posture: dict[str, str] = {}
    contradictions: list[str] = []

    for mech in ("spf", "dkim", "dmarc"):
        values = observed[mech]
        if not values:
            posture[mech] = "unavailable"
            continue

        unique_vals = set(values)
        if len(unique_vals) > 1:
            contradictions.append(f"{mech.upper()}: {', '.join(sorted(unique_vals))}")

        # Conservative resolution: select highest-risk status observed
        posture[mech] = max(values, key=lambda s: _STATUS_PRIORITY.get(s, 0))

    indicators: list[RiskIndicator] = []

    if not auth_headers:
        indicators.append(
            RiskIndicator(
                id="missing-auth-results-header",
                severity="info",
                title="Authentication-Results header absent",
                evidence="No Authentication-Results header supplied",
                explanation="SPF, DKIM, and DMARC posture cannot be determined without Authentication-Results headers.",
            )
        )

    if contradictions:
        indicators.append(
            RiskIndicator(
                id="contradictory-auth-evidence",
                severity="medium",
                title="Contradictory authentication header results",
                evidence="; ".join(contradictions),
                explanation="Multiple Authentication-Results headers reported conflicting statuses; resolved conservatively.",
            )
        )

    for mech in ("spf", "dkim", "dmarc"):
        status_val = posture[mech]
        if status_val == "fail":
            indicators.append(
                RiskIndicator(
                    id=f"{mech}-fail",
                    severity="high",
                    title=f"{mech.upper()} check failed in supplied headers",
                    evidence=f"{mech}={status_val}",
                    explanation=f"Supplied Authentication-Results header reported {mech.upper()} failure.",
                )
            )
        elif status_val == "softfail":
            indicators.append(
                RiskIndicator(
                    id=f"{mech}-softfail",
                    severity="medium",
                    title=f"{mech.upper()} softfail in supplied headers",
                    evidence=f"{mech}={status_val}",
                    explanation=f"Supplied Authentication-Results header reported {mech.upper()} softfail.",
                )
            )
        elif status_val in ("none", "neutral"):
            indicators.append(
                RiskIndicator(
                    id=f"{mech}-{status_val}",
                    severity="low",
                    title=f"{mech.upper()} {status_val} in supplied headers",
                    evidence=f"{mech}={status_val}",
                    explanation=f"Supplied Authentication-Results header reported {mech.upper()} as '{status_val}'.",
                )
            )

    summary = (
        f"Header-only auth posture — SPF: {posture['spf']}, DKIM: {posture['dkim']}, "
        f"DMARC: {posture['dmarc']}. Parsed from supplied headers only; not independently verified via DNS."
    )

    return AnalyzerResult(
        analyzer="email_auth_posture",
        status="ok",
        risk_indicators=indicators,
        summary=summary,
        metadata={
            "spf": posture["spf"],
            "dkim": posture["dkim"],
            "dmarc": posture["dmarc"],
            "headers_inspected": len(auth_headers),
            "independently_verified_via_dns": False,
            "disclaimer": "Results are parsed from supplied email headers only and are not independently verified via DNS.",
        },
    )
