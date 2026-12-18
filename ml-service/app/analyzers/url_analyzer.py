"""Deterministic, passive URL structural analyzer (zero-execution policy)."""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlsplit

from app.schemas.analyzers import AnalyzerResult, RiskIndicator

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x1f\x7f]")
_SCHEME_RE = re.compile(r"^([a-zA-Z][a-zA-Z0-9+.-]*):")
_PERCENT_ENC_RE = re.compile(r"%[0-9a-fA-F]{2}")

_URL_SHORTENERS = frozenset(
    {
        "bit.ly",
        "tinyurl.com",
        "t.co",
        "goo.gl",
        "ow.ly",
        "is.gd",
        "buff.ly",
        "rb.gy",
        "cutt.ly",
        "tiny.cc",
    }
)

_LURE_TOKENS = (
    "login",
    "signin",
    "verify",
    "update",
    "secure",
    "account",
    "password",
    "credential",
    "payroll",
    "billing",
    "wallet",
    "confirm",
)

_DECEPTIVE_BRAND_TOKENS = (
    "paypal",
    "microsoft",
    "apple",
    "google",
    "amazon",
    "okta",
    "office365",
)


def refang_url(raw_url: str) -> str:
    """Convert supported defanged forms (`hxxp`, `[.]`, `(.)`) into standard form locally."""
    text = raw_url.strip()
    text = re.sub(r"^hxxps://", "https://", text, flags=re.IGNORECASE)
    text = re.sub(r"^hxxp://", "http://", text, flags=re.IGNORECASE)
    text = text.replace("[.]", ".").replace("(.)", ".")
    return text


def defang_url(url: str) -> str:
    """Return a non-clickable defanged representation for safe display."""
    text = re.sub(r"^https://", "hxxps://", url, flags=re.IGNORECASE)
    text = re.sub(r"^http://", "hxxp://", text, flags=re.IGNORECASE)
    parts = urlsplit(url)
    if parts.hostname:
        safe_host = parts.hostname.replace(".", "[.]")
        if ":" in parts.hostname and not safe_host.startswith("["):
            safe_host = f"[{safe_host}]"
        port_part = f":{parts.port}" if parts.port else ""
        scheme = "hxxps" if parts.scheme == "https" else "hxxp"
        query_part = f"?{parts.query}" if parts.query else ""
        return f"{scheme}://{safe_host}{port_part}{parts.path}{query_part}"
    return text.replace(".", "[.]")


def _is_ip_literal(hostname: str) -> bool:
    cleaned = hostname.strip("[]")
    try:
        ipaddress.ip_address(cleaned)
        return True
    except ValueError:
        return False


def analyze_url_structure(raw_url: str) -> AnalyzerResult:
    """
    Perform deterministic, passive structural analysis on a URL string.
    Never fetches, crawls, renders, or resolves DNS for the submitted URL.
    """
    if not isinstance(raw_url, str) or not raw_url.strip():
        return AnalyzerResult(
            analyzer="url_structural",
            status="invalid",
            summary="Empty or missing URL input.",
            metadata={"error": "Enter a non-empty URL string."},
        )

    trimmed = raw_url.strip()
    if _CONTROL_CHAR_RE.search(trimmed) or any(ch.isspace() for ch in trimmed):
        return AnalyzerResult(
            analyzer="url_structural",
            status="invalid",
            summary="URL contains whitespace or control characters.",
            metadata={"error": "Invalid characters in URL."},
        )

    scheme_match = _SCHEME_RE.match(trimmed)
    if scheme_match:
        raw_scheme = scheme_match.group(1).lower()
        if raw_scheme not in ("http", "https", "hxxp", "hxxps"):
            return AnalyzerResult(
                analyzer="url_structural",
                status="invalid",
                summary=f"Unsupported URL scheme '{raw_scheme}'.",
                metadata={"error": "Only HTTP and HTTPS URLs are supported."},
            )

    normalized_input = refang_url(trimmed)
    if "\\" in normalized_input:
        return AnalyzerResult(
            analyzer="url_structural",
            status="invalid",
            summary="URL contains invalid backslash characters.",
            metadata={"error": "Malformed URL syntax."},
        )

    with_scheme = (
        normalized_input
        if _SCHEME_RE.match(normalized_input)
        else f"http://{normalized_input}"
    )

    try:
        parsed = urlsplit(with_scheme)
        port = parsed.port
    except ValueError:
        return AnalyzerResult(
            analyzer="url_structural",
            status="invalid",
            summary="Malformed URL or invalid port.",
            metadata={"error": "Unable to parse URL structure."},
        )

    hostname = (parsed.hostname or "").lower().strip(".")
    if not hostname or parsed.scheme not in ("http", "https"):
        return AnalyzerResult(
            analyzer="url_structural",
            status="invalid",
            summary="Unable to extract a valid HTTP/HTTPS hostname.",
            metadata={"error": "Missing or invalid hostname."},
        )

    indicators: list[RiskIndicator] = []
    is_ip = _is_ip_literal(hostname)
    labels = [lbl for lbl in hostname.split(".") if lbl]
    has_punycode = any(lbl.startswith("xn--") for lbl in labels)

    if parsed.scheme == "http":
        indicators.append(
            RiskIndicator(
                id="insecure-http-scheme",
                severity="low",
                title="Unencrypted HTTP scheme",
                evidence="http://",
                explanation="URL uses unencrypted HTTP rather than HTTPS.",
            )
        )

    if is_ip:
        indicators.append(
            RiskIndicator(
                id="ip-address-host",
                severity="high",
                title="Direct IP address hostname",
                evidence=hostname,
                explanation="Links using raw IP addresses instead of a domain name are common in credential phishing.",
            )
        )

    if has_punycode:
        indicators.append(
            RiskIndicator(
                id="punycode-hostname",
                severity="high",
                title="Punycode (xn--) hostname label",
                evidence=hostname,
                explanation="Internationalized punycode labels can be used to visually mimic trusted domains.",
            )
        )

    if not is_ip and len(labels) >= 4:
        indicators.append(
            RiskIndicator(
                id="excessive-subdomains",
                severity="medium",
                title="Multiple subdomain levels",
                evidence=f"{len(labels)} labels in {hostname}",
                explanation="Deep subdomain nesting can obscure the registered base domain.",
            )
        )

    if len(trimmed) > 90:
        indicators.append(
            RiskIndicator(
                id="long-url",
                severity="low",
                title="Unusually long URL string",
                evidence=f"{len(trimmed)} characters",
                explanation="Long URLs are sometimes used to hide parameters or destination hosts.",
            )
        )

    if hostname in _URL_SHORTENERS:
        indicators.append(
            RiskIndicator(
                id="url-shortener-domain",
                severity="medium",
                title="Known URL shortener domain",
                evidence=hostname,
                explanation="Shortened URLs obscure the final destination without resolving redirects.",
            )
        )

    if port is not None and port not in (80, 443):
        indicators.append(
            RiskIndicator(
                id="unusual-port",
                severity="medium",
                title="Non-standard HTTP/HTTPS port",
                evidence=f"port {port}",
                explanation="Legitimate web services rarely require explicit non-standard ports.",
            )
        )

    if parsed.username is not None or parsed.password is not None or "@" in parsed.netloc:
        indicators.append(
            RiskIndicator(
                id="userinfo-in-url",
                severity="high",
                title="Embedded user-information (@) in URL",
                evidence=parsed.netloc,
                explanation="User-information before '@' can mislead readers about the actual destination host.",
            )
        )

    enc_matches = _PERCENT_ENC_RE.findall(trimmed)
    if "%25" in trimmed.lower() or len(enc_matches) >= 3:
        indicators.append(
            RiskIndicator(
                id="suspicious-encoding",
                severity="medium",
                title="Heavy or nested percent-encoding",
                evidence=f"{len(enc_matches)} percent-encoded sequences",
                explanation="Repeated or nested percent-encoding can obfuscate keywords or paths.",
            )
        )

    combined_lower = f"{hostname}{parsed.path}?{parsed.query}".lower()
    matched_lures = [tok for tok in _LURE_TOKENS if tok in combined_lower]
    matched_brands = [b for b in _DECEPTIVE_BRAND_TOKENS if b in hostname]
    if matched_lures or (matched_brands and not is_ip):
        evidence_parts = []
        if matched_lures:
            evidence_parts.append(f"lure tokens: {', '.join(matched_lures)}")
        if matched_brands:
            evidence_parts.append(f"brand tokens in host: {', '.join(matched_brands)}")
        indicators.append(
            RiskIndicator(
                id="misleading-host-or-path",
                severity="medium" if len(matched_lures) >= 2 or matched_brands else "low",
                title="Credential lure or brand-like hostname pattern",
                evidence="; ".join(evidence_parts),
                explanation="Presence of login/account keywords or brand names in untrusted URLs warrants closer inspection.",
            )
        )

    safe_display = defang_url(parsed.geturl())
    summary = (
        f"Passive structural inspection found {len(indicators)} indicator(s). "
        "Structural heuristics alone cannot establish whether a URL is malicious."
    )

    return AnalyzerResult(
        analyzer="url_structural",
        status="ok",
        risk_indicators=indicators,
        summary=summary,
        metadata={
            "defanged_url": safe_display,
            "scheme": parsed.scheme,
            "hostname": hostname,
            "port": port,
            "path": parsed.path or "/",
            "is_ip_host": is_ip,
            "has_punycode": has_punycode,
            "subdomain_count": 0 if is_ip else max(0, len(labels) - 2),
            "heuristics_only": True,
        },
    )
