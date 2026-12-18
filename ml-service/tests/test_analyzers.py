"""Comprehensive tests for M9 passive security analyzers (zero-execution policy)."""

from email.message import EmailMessage
import socket
import pytest

from app.analyzers import (
    MAX_EML_BYTES,
    analyze_email_auth,
    analyze_eml_content,
    analyze_url_structure,
)


def _forbid_network(*_args, **_kwargs):
    raise AssertionError("Analyzers must never perform network or DNS calls.")


# ---------------------------------------------------------------------------
# 1. URL Structural Analyzer
# ---------------------------------------------------------------------------


def test_url_analyzer_valid_http_and_https_and_defanged():
    https_res = analyze_url_structure("https://docs.corp.example/security/guide")
    assert https_res.status == "ok"
    assert https_res.metadata["scheme"] == "https"
    assert https_res.metadata["hostname"] == "docs.corp.example"
    assert https_res.metadata["defanged_url"] == "hxxps://docs[.]corp[.]example/security/guide"
    assert https_res.metadata["heuristics_only"] is True

    http_res = analyze_url_structure("http://intranet.example/portal")
    assert http_res.status == "ok"
    assert any(ind.id == "insecure-http-scheme" for ind in http_res.risk_indicators)

    defanged_res = analyze_url_structure("hxxps://portal[.]example/auth")
    assert defanged_res.status == "ok"
    assert defanged_res.metadata["hostname"] == "portal.example"
    assert defanged_res.metadata["defanged_url"] == "hxxps://portal[.]example/auth"


def test_url_analyzer_rejects_invalid_and_malformed_inputs():
    for bad in (
        "",
        "   ",
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/passwd",
        "https://example.com\\bad",
        "https://example.com/has space",
        "https://example.com:99999/badport",
        "http://",
    ):
        res = analyze_url_structure(bad)
        assert res.status == "invalid"


def test_url_analyzer_detects_structural_indicators():
    ip_res = analyze_url_structure("http://192.0.2.42:8443/login/verify")
    ip_ids = {i.id for i in ip_res.risk_indicators}
    assert {"insecure-http-scheme", "ip-address-host", "unusual-port", "misleading-host-or-path"} <= ip_ids

    puny_res = analyze_url_structure("https://user:pass@xn--pple-43d.sub1.sub2.example/confirm")
    puny_ids = {i.id for i in puny_res.risk_indicators}
    assert {"punycode-hostname", "excessive-subdomains", "userinfo-in-url"} <= puny_ids

    long_and_encoded = (
        "https://bit.ly/reset%2520%20%21%40?" + ("a=1&" * 25)
    )
    long_res = analyze_url_structure(long_and_encoded)
    long_ids = {i.id for i in long_res.risk_indicators}
    assert {"url-shortener-domain", "long-url", "suspicious-encoding"} <= long_ids


def test_url_analyzer_makes_no_network_or_dns_calls(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(socket, "getaddrinfo", _forbid_network)
    monkeypatch.setattr(socket, "create_connection", _forbid_network)
    res = analyze_url_structure("https://login-check.example/verify")
    assert res.status == "ok"


# ---------------------------------------------------------------------------
# 2. Email MIME Analyzer
# ---------------------------------------------------------------------------


def test_mime_analyzer_plain_text_and_missing_optional_headers():
    eml = (
        b"From: sender@corp.example\r\n"
        b"Subject: Plain Text Notice\r\n"
        b"\r\n"
        b"Please review https://docs.corp.example/info for details.\r\n"
    )
    res = analyze_eml_content(eml)
    assert res.status == "ok"
    assert res.metadata["sender"] == "sender@corp.example"
    assert res.metadata["recipients"] == []
    assert res.metadata["has_plain_text"] is True
    assert res.metadata["has_html"] is False
    assert "hxxps://docs[.]corp[.]example/info" in res.metadata["extracted_urls"]


def test_mime_analyzer_html_and_multipart_with_multiple_recipients_and_attachments(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(socket, "getaddrinfo", _forbid_network)

    msg = EmailMessage()
    msg["From"] = "Payroll <notice@payroll.example>"
    msg["Reply-To"] = "support@external-reply.example"
    msg["To"] = "alice@corp.example, bob@corp.example"
    msg["Cc"] = "audit@corp.example"
    msg["Subject"] = "Multipart Notice"
    msg["Date"] = "Fri, 18 Dec 2026 12:00:00 +0000"
    msg["Authentication-Results"] = "mx.example; spf=pass; dkim=pass; dmarc=pass"
    msg.set_content("Visit hxxps://intranet[.]example/home")
    msg.add_alternative(
        "<html><body><script>evil()</script>"
        "<a href='https://portal.example/login'>Click</a></body></html>",
        subtype="html",
    )
    msg.add_attachment(
        b"MZ-fake-executable-bytes",
        maintype="application",
        subtype="octet-stream",
        filename="invoice_update.exe",
    )

    res = analyze_eml_content(msg.as_bytes())
    assert res.status == "ok"
    assert res.metadata["attachments_executed"] is False
    assert res.metadata["recipients"] == [
        "alice@corp.example",
        "bob@corp.example",
        "audit@corp.example",
    ]
    assert res.metadata["has_plain_text"] is True
    assert res.metadata["has_html"] is True
    assert "hxxps://intranet[.]example/home" in res.metadata["extracted_urls"]
    assert "hxxps://portal[.]example/login" in res.metadata["extracted_urls"]
    assert res.metadata["attachments"] == [
        {
            "filename": "invoice_update.exe",
            "mime_type": "application/octet-stream",
            "size_bytes": 24,
        }
    ]
    ids = {i.id for i in res.risk_indicators}
    assert {"reply-to-domain-mismatch", "risky-attachment-extension", "urls-found-in-email"} <= ids


def test_mime_analyzer_handles_malformed_and_oversized_inputs():
    empty_res = analyze_eml_content(b"   ")
    assert empty_res.status == "invalid"

    oversized = b"A" * (MAX_EML_BYTES + 1)
    big_res = analyze_eml_content(oversized)
    assert big_res.status == "invalid"
    assert "5 mb" in big_res.metadata["error"].lower()

    malformed = b"From: broken\r\nContent-Type: multipart/mixed; boundary=\"abc\"\r\n\r\n--abc\r\nunterminated"
    malformed_res = analyze_eml_content(malformed)
    assert malformed_res.status == "ok"


# ---------------------------------------------------------------------------
# 3. Email Authentication Posture Analyzer
# ---------------------------------------------------------------------------


def test_auth_analyzer_pass_fail_softfail_and_partial(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(socket, "getaddrinfo", _forbid_network)

    pass_res = analyze_email_auth(
        {"Authentication-Results": "mx.corp.example; spf=pass; dkim=pass; dmarc=pass"}
    )
    assert pass_res.status == "ok"
    assert pass_res.metadata["spf"] == "pass"
    assert pass_res.metadata["dkim"] == "pass"
    assert pass_res.metadata["dmarc"] == "pass"
    assert pass_res.metadata["independently_verified_via_dns"] is False

    fail_res = analyze_email_auth(
        {"Authentication-Results": "mx.corp.example; spf=softfail; dkim=fail; dmarc=none"}
    )
    assert fail_res.metadata["spf"] == "softfail"
    assert fail_res.metadata["dkim"] == "fail"
    assert fail_res.metadata["dmarc"] == "none"
    fail_ids = {i.id for i in fail_res.risk_indicators}
    assert {"spf-softfail", "dkim-fail", "dmarc-none"} <= fail_ids

    partial_res = analyze_email_auth(
        {"Authentication-Results": "mx.corp.example; spf=pass"}
    )
    assert partial_res.metadata["spf"] == "pass"
    assert partial_res.metadata["dkim"] == "unavailable"
    assert partial_res.metadata["dmarc"] == "unavailable"


def test_auth_analyzer_missing_malformed_and_contradictory_headers():
    missing_res = analyze_email_auth({})
    assert missing_res.metadata["spf"] == "unavailable"
    assert missing_res.metadata["dkim"] == "unavailable"
    assert missing_res.metadata["dmarc"] == "unavailable"
    assert any(i.id == "missing-auth-results-header" for i in missing_res.risk_indicators)

    malformed_res = analyze_email_auth(
        {"Authentication-Results": ";;; garbage=123 ; spf=???"}
    )
    assert malformed_res.metadata["spf"] == "unavailable"

    contradictory_res = analyze_email_auth(
        [
            ("Authentication-Results", "mx1.example; spf=pass; dkim=pass"),
            ("Authentication-Results", "mx2.example; spf=fail; dkim=pass"),
        ]
    )
    assert contradictory_res.metadata["spf"] == "fail"
    assert contradictory_res.metadata["dkim"] == "pass"
    assert any(
        i.id == "contradictory-auth-evidence" for i in contradictory_res.risk_indicators
    )
