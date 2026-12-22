"""Tests for M10 FastAPI internal analysis endpoints (/internal/v1/analyze/*)."""

from email.message import EmailMessage
from pathlib import Path
import socket

from fastapi.testclient import TestClient
import pytest

from app.analyzers import MAX_EML_BYTES
from app.config import Settings
from app.main import create_app
from app.ml.pipeline import save_model_bundle, train_model
from training.train import load_records_from_file

FIXTURE_CSV = Path(__file__).resolve().parent / "fixtures" / "sample_urls.csv"
TEST_API_KEY = "unit_test_internal_api_key_987654321"


def _make_settings(model_path: Path) -> Settings:
    return Settings(
        APP_ENV="test",
        INTERNAL_API_KEY=TEST_API_KEY,
        MODEL_PATH=str(model_path),
    )


def _forbid_network(*_args, **_kwargs):
    raise AssertionError("FastAPI internal analyzers must never perform network/DNS calls.")


def test_analyze_url_requires_api_key_and_handles_missing_model(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path / "missing.joblib"))
    with TestClient(app) as client:
        unauth = client.post("/internal/v1/analyze/url", json={"url": "https://example.com"})
        assert unauth.status_code == 401

        res = client.post(
            "/internal/v1/analyze/url",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"url": "http://192.0.2.42/login/verify"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["ml_available"] is False
        assert body["ml_prediction"] is None
        assert body["url_analysis"]["metadata"]["defanged_url"] == "hxxp://192[.]0[.]2[.]42/login/verify"


def test_analyze_url_with_trained_model_and_no_network(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(socket, "getaddrinfo", _forbid_network)
    monkeypatch.setattr(socket, "create_connection", _forbid_network)

    records = load_records_from_file(FIXTURE_CSV)
    bundle = train_model(records, dataset_source="fixture:sample_urls.csv")
    artifact = save_model_bundle(bundle, tmp_path / "model.joblib")

    app = create_app(settings=_make_settings(artifact))
    with TestClient(app) as client:
        res = client.post(
            "/internal/v1/analyze/url",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"url": "https://intranet.corp.example/docs/handbook"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["ml_available"] is True
        assert body["ml_prediction"]["predicted_label"] in ("safe", "phishing")


def test_analyze_eml_caps_urls_at_5_enforces_5mb_limit_and_stays_in_memory(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(socket, "getaddrinfo", _forbid_network)

    records = load_records_from_file(FIXTURE_CSV)
    bundle = train_model(records, dataset_source="fixture:sample_urls.csv")
    artifact = save_model_bundle(bundle, tmp_path / "model.joblib")

    msg = EmailMessage()
    msg["From"] = "alerts@corp.example"
    msg["To"] = "analyst@corp.example"
    msg["Subject"] = "Seven Links"
    msg["Authentication-Results"] = "mx.corp.example; spf=pass; dkim=fail; dmarc=pass"
    links = "\n".join(f"https://link{i}.example/path" for i in range(1, 8))
    msg.set_content(f"Links:\n{links}\n")

    app = create_app(settings=_make_settings(artifact))
    with TestClient(app) as client:
        res = client.post(
            "/internal/v1/analyze/eml",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            files={"file": ("sample.eml", msg.as_bytes(), "message/rfc822")},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["total_urls_detected"] == 7
        assert body["urls_analyzed_count"] == 5
        assert len(body["url_analyses"]) == 5
        assert body["auth_analysis"]["metadata"]["spf"] == "pass"
        assert body["auth_analysis"]["metadata"]["dkim"] == "fail"
        assert body["mime_analysis"]["metadata"]["attachments_executed"] is False

        oversized = b"A" * (MAX_EML_BYTES + 100)
        big_res = client.post(
            "/internal/v1/analyze/eml",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            files={"file": ("too_big.eml", oversized, "message/rfc822")},
        )
        assert big_res.status_code == 413


def test_analyze_text_handles_missing_headers_honestly(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path / "missing.joblib"))
    with TestClient(app) as client:
        res = client.post(
            "/internal/v1/analyze/text",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"body": "Check https://portal.example/login for details."},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["auth_analysis"]["metadata"]["spf"] == "unavailable"
        assert body["auth_analysis"]["metadata"]["dkim"] == "unavailable"
        assert body["auth_analysis"]["metadata"]["dmarc"] == "unavailable"
        assert body["urls_analyzed_count"] == 1


def test_analyze_eml_rejects_truncated_and_malformed_multipart_and_preserves_midline_boundary(
    tmp_path: Path,
):
    app = create_app(settings=_make_settings(tmp_path / "missing.joblib"))
    boundary = "testboundary123"
    ct = f"multipart/form-data; boundary={boundary}"

    with TestClient(app) as client:
        # 1. Missing closing boundary (truncated upload) -> 400
        truncated = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="a.eml"\r\n'
            f"Content-Type: message/rfc822\r\n\r\n"
            f"Subject: Partial\r\n\r\nBody cut off"
        ).encode("utf-8")
        r1 = client.post(
            "/internal/v1/analyze/eml",
            headers={"X-Internal-API-Key": TEST_API_KEY, "Content-Type": ct},
            content=truncated,
        )
        assert r1.status_code == 400

        # 2. Truncated part headers (no blank line after Content-Disposition) -> 400
        bad_headers = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"\r\n'
            f"\r\n--{boundary}--\r\n"
        ).encode("utf-8")
        r2 = client.post(
            "/internal/v1/analyze/eml",
            headers={"X-Internal-API-Key": TEST_API_KEY, "Content-Type": ct},
            content=bad_headers,
        )
        assert r2.status_code == 400

        # 3. Invalid opening framing (preamble before opening boundary) -> 400
        bad_open = (
            f"garbage\r\n--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"\r\n\r\n'
            f"Subject: Hi\r\n\r\nBody\r\n--{boundary}--\r\n"
        ).encode("utf-8")
        r3 = client.post(
            "/internal/v1/analyze/eml",
            headers={"X-Internal-API-Key": TEST_API_KEY, "Content-Type": ct},
            content=bad_open,
        )
        assert r3.status_code == 400

        # 4. Mid-line boundary-like string inside email body must remain part of email content
        valid_with_midline = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="mid.eml"\r\n'
            f"Content-Type: message/rfc822\r\n\r\n"
            f"From: sender@corp.example\r\n"
            f"Subject: Midline Boundary Test\r\n\r\n"
            f"Text containing --{boundary} mid-line and https://safe.example/doc\r\n"
            f"\r\n--{boundary}--\r\n"
        ).encode("utf-8")
        r4 = client.post(
            "/internal/v1/analyze/eml",
            headers={"X-Internal-API-Key": TEST_API_KEY, "Content-Type": ct},
            content=valid_with_midline,
        )
        assert r4.status_code == 200
        assert r4.json()["urls_analyzed_count"] == 1
        assert "hxxps://safe[.]example/doc" in r4.json()["mime_analysis"]["metadata"]["extracted_urls"]
