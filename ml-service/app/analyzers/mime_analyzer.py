"""In-memory `.eml` MIME analyzer (zero-execution, 5 MB strict limit)."""

from __future__ import annotations

from email import policy
from email.parser import BytesParser
from email.utils import getaddresses
from html.parser import HTMLParser
import re
from typing import Any

from app.analyzers.url_analyzer import defang_url, refang_url
from app.schemas.analyzers import AnalyzerResult, RiskIndicator

MAX_EML_BYTES = 5 * 1024 * 1024  # 5 MB

_URL_IN_TEXT_RE = re.compile(
    r"\b(?:https?|hxxps?)://[^\s<>\"'()]+",
    re.IGNORECASE,
)

_RISKY_ATTACHMENT_EXTS = (
    ".exe",
    ".scr",
    ".bat",
    ".cmd",
    ".ps1",
    ".vbs",
    ".js",
    ".jse",
    ".hta",
    ".iso",
    ".lnk",
    ".dll",
)


class _SafeHtmlLinkAndTextParser(HTMLParser):
    """Extract visible text and href URLs as plain strings without rendering or executing."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.text_chunks: list[str] = []
        self.href_urls: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lower_tag = tag.lower()
        if lower_tag in ("script", "style"):
            self._skip_depth += 1
            return
        if lower_tag == "a":
            for attr_name, attr_val in attrs:
                if attr_name.lower() == "href" and isinstance(attr_val, str):
                    cleaned = attr_val.strip()
                    if _URL_IN_TEXT_RE.match(cleaned):
                        self.href_urls.append(cleaned)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in ("script", "style") and self._skip_depth > 0:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0 and data:
            self.text_chunks.append(data)


def _extract_domain(address: str | None) -> str | None:
    if not address or "@" not in address:
        return None
    return address.rsplit("@", 1)[-1].strip().lower() or None


def _normalize_urls(candidates: list[str]) -> list[str]:
    seen: set[str] = set()
    defanged_list: list[str] = []
    for raw in candidates:
        cleaned = raw.rstrip(".,;:!?)]>'\"")
        refanged = refang_url(cleaned)
        safe = defang_url(refanged)
        if safe and safe not in seen:
            seen.add(safe)
            defanged_list.append(safe)
    return defanged_list


def analyze_eml_content(
    raw_eml: bytes | str,
    *,
    max_bytes: int = MAX_EML_BYTES,
) -> AnalyzerResult:
    """
    Parse `.eml` email content strictly in memory.
    Never saves, extracts, or executes attachments, and never fetches extracted URLs.
    """
    if raw_eml is None:
        return AnalyzerResult(
            analyzer="email_mime",
            status="invalid",
            summary="No email content provided.",
            metadata={"error": "Email content is required."},
        )

    if isinstance(raw_eml, str):
        raw_bytes = raw_eml.encode("utf-8", errors="replace")
    elif isinstance(raw_eml, (bytes, bytearray)):
        raw_bytes = bytes(raw_eml)
    else:
        return AnalyzerResult(
            analyzer="email_mime",
            status="invalid",
            summary="Unsupported email input type.",
            metadata={"error": "Email content must be bytes or string."},
        )

    if not raw_bytes.strip():
        return AnalyzerResult(
            analyzer="email_mime",
            status="invalid",
            summary="Email content is empty.",
            metadata={"error": "Email content must not be empty."},
        )

    if len(raw_bytes) > max_bytes:
        return AnalyzerResult(
            analyzer="email_mime",
            status="invalid",
            summary=f"Email input exceeds maximum allowed size of {max_bytes} bytes.",
            metadata={
                "error": "Email content exceeds 5 MB limit.",
                "size_bytes": len(raw_bytes),
                "max_bytes": max_bytes,
            },
        )

    try:
        message = BytesParser(policy=policy.default).parsebytes(raw_bytes)
    except Exception:
        return AnalyzerResult(
            analyzer="email_mime",
            status="error",
            summary="Failed to parse malformed MIME message.",
            metadata={"error": "Unable to parse MIME structure."},
        )

    subject = str(message.get("Subject") or "").strip() or None
    date_header = str(message.get("Date") or "").strip() or None
    message_id = str(message.get("Message-ID") or "").strip() or None
    from_addrs = [addr for _, addr in getaddresses(message.get_all("From", [])) if addr]
    to_addrs = [addr for _, addr in getaddresses(message.get_all("To", [])) if addr]
    cc_addrs = [addr for _, addr in getaddresses(message.get_all("Cc", [])) if addr]
    reply_to_addrs = [
        addr for _, addr in getaddresses(message.get_all("Reply-To", [])) if addr
    ]
    auth_results_headers = [
        str(val).strip() for val in message.get_all("Authentication-Results", []) if str(val).strip()
    ]

    sender = from_addrs[0] if from_addrs else None
    recipients = to_addrs + cc_addrs

    plain_parts: list[str] = []
    html_text_parts: list[str] = []
    raw_url_candidates: list[str] = []
    attachments: list[dict[str, Any]] = []

    for part in message.walk():
        if part.is_multipart():
            continue

        content_disposition = str(part.get_content_disposition() or "").lower()
        filename = part.get_filename()
        content_type = str(part.get_content_type() or "application/octet-stream").lower()

        if content_disposition == "attachment" or filename:
            try:
                payload_bytes = part.get_payload(decode=True)
                size_bytes = len(payload_bytes) if isinstance(payload_bytes, (bytes, bytearray)) else None
            except Exception:
                size_bytes = None

            attachments.append(
                {
                    "filename": str(filename) if filename else "unnamed-attachment",
                    "mime_type": content_type,
                    "size_bytes": size_bytes,
                }
            )
            continue

        if content_type == "text/plain":
            try:
                text = part.get_content()
            except Exception:
                raw_part = part.get_payload(decode=True) or b""
                text = raw_part.decode("utf-8", errors="replace") if isinstance(raw_part, (bytes, bytearray)) else ""
            if isinstance(text, str) and text.strip():
                plain_parts.append(text)
                raw_url_candidates.extend(_URL_IN_TEXT_RE.findall(text))
        elif content_type == "text/html":
            try:
                html_body = part.get_content()
            except Exception:
                raw_part = part.get_payload(decode=True) or b""
                html_body = raw_part.decode("utf-8", errors="replace") if isinstance(raw_part, (bytes, bytearray)) else ""
            if isinstance(html_body, str) and html_body.strip():
                parser = _SafeHtmlLinkAndTextParser()
                parser.feed(html_body)
                parser.close()
                visible = " ".join(parser.text_chunks).strip()
                if visible:
                    html_text_parts.append(visible)
                raw_url_candidates.extend(parser.href_urls)
                raw_url_candidates.extend(_URL_IN_TEXT_RE.findall(visible))

    extracted_urls = _normalize_urls(raw_url_candidates)
    indicators: list[RiskIndicator] = []

    if message.defects:
        indicators.append(
            RiskIndicator(
                id="malformed-mime-defects",
                severity="low",
                title="MIME structure defects detected",
                evidence=f"{len(message.defects)} parser defect(s)",
                explanation="The email contains non-standard or malformed MIME formatting.",
            )
        )

    sender_domain = _extract_domain(sender)
    reply_domain = _extract_domain(reply_to_addrs[0] if reply_to_addrs else None)
    if sender_domain and reply_domain and sender_domain != reply_domain:
        indicators.append(
            RiskIndicator(
                id="reply-to-domain-mismatch",
                severity="medium",
                title="Reply-To domain differs from From domain",
                evidence=f"From: {sender_domain}, Reply-To: {reply_domain}",
                explanation="Mismatched Reply-To domains can redirect replies to an attacker-controlled inbox.",
            )
        )

    risky_attachments = [
        att["filename"]
        for att in attachments
        if any(att["filename"].lower().endswith(ext) for ext in _RISKY_ATTACHMENT_EXTS)
    ]
    if risky_attachments:
        indicators.append(
            RiskIndicator(
                id="risky-attachment-extension",
                severity="high",
                title="Potentially executable or script attachment declared",
                evidence=", ".join(risky_attachments),
                explanation="Executable or script attachments pose elevated malware risk (not executed or extracted).",
            )
        )

    if extracted_urls:
        indicators.append(
            RiskIndicator(
                id="urls-found-in-email",
                severity="info",
                title="Embedded URLs extracted as text",
                evidence=f"{len(extracted_urls)} unique URL(s) defanged",
                explanation="URLs were extracted passively as text and defanged without fetching.",
            )
        )

    body_text = "\n".join(plain_parts or html_text_parts).strip()
    body_excerpt = body_text[:1000] if body_text else None

    return AnalyzerResult(
        analyzer="email_mime",
        status="ok",
        risk_indicators=indicators,
        summary=(
            f"Parsed MIME message in memory ({len(raw_bytes)} bytes): "
            f"{len(extracted_urls)} URL(s), {len(attachments)} attachment(s)."
        ),
        metadata={
            "size_bytes": len(raw_bytes),
            "subject": subject,
            "sender": sender,
            "recipients": recipients,
            "reply_to": reply_to_addrs,
            "date": date_header,
            "message_id": message_id,
            "has_plain_text": bool(plain_parts),
            "has_html": bool(html_text_parts),
            "body_excerpt": body_excerpt,
            "extracted_urls": extracted_urls,
            "attachments": attachments,
            "authentication_results_headers": auth_results_headers,
            "attachments_executed": False,
        },
    )
