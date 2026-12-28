"""FastAPI application, internal API-key security, and input validation tests."""

import logging
from pathlib import Path
from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest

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
        MAX_URL_LENGTH=256,
    )


def _train_fixture_artifact(target_path: Path) -> Path:
    records = load_records_from_file(FIXTURE_CSV)
    bundle = train_model(records, dataset_source="fixture:sample_urls.csv")
    return save_model_bundle(bundle, target_path)


def test_settings_rejects_missing_or_weak_internal_api_key(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("INTERNAL_API_KEY", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)

    with pytest.raises(ValidationError):
        Settings(_env_file=None, INTERNAL_API_KEY="short")

    with pytest.raises(ValidationError):
        Settings(_env_file=None, INTERNAL_API_KEY="replace_with_shared_internal_api_key")


def test_health_reports_unavailable_honestly_when_model_missing(tmp_path: Path):
    settings = _make_settings(tmp_path / "missing.joblib")
    app = create_app(settings=settings)

    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "degraded"
        assert body["model_available"] is False
        assert body["model_version"] is None
        assert TEST_API_KEY not in res.text
        assert str(tmp_path) not in res.text

        pred = client.post(
            "/internal/v1/predict",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"url": "https://example.com"},
        )
        assert pred.status_code == 503
        assert "unavailable" in pred.json()["detail"].lower()


def test_api_key_security_and_prediction_flow(tmp_path: Path, caplog: pytest.LogCaptureFixture):
    artifact = _train_fixture_artifact(tmp_path / "phishing_pipeline.joblib")
    settings = _make_settings(artifact)
    app = create_app(settings=settings)

    wrong_key = "wrong_internal_api_key_000000000"

    with caplog.at_level(logging.DEBUG):
        with TestClient(app) as client:
            health = client.get("/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"
            assert health.json()["model_available"] is True

            missing_key_res = client.post(
                "/internal/v1/predict",
                json={"url": "https://intranet.example"},
            )
            assert missing_key_res.status_code == 401
            assert TEST_API_KEY not in missing_key_res.text

            wrong_key_res = client.post(
                "/internal/v1/predict",
                headers={"X-Internal-API-Key": wrong_key},
                json={"url": "https://intranet.example"},
            )
            assert wrong_key_res.status_code == 401
            assert wrong_key not in wrong_key_res.text
            assert TEST_API_KEY not in wrong_key_res.text

            ok_res = client.post(
                "/internal/v1/predict",
                headers={"X-Internal-API-Key": TEST_API_KEY},
                json={"url": "http://192.0.2.45/login/verify-payroll-session"},
            )
            assert ok_res.status_code == 200
            data = ok_res.json()
            assert data["predicted_label"] in ("safe", "phishing")
            assert isinstance(data["confidence"], float)
            assert data["is_ml_classification_only"] is True
            assert "not a complete security verdict" in data["disclaimer"].lower()
            assert TEST_API_KEY not in ok_res.text

    assert TEST_API_KEY not in caplog.text
    assert wrong_key not in caplog.text


def test_predict_input_validation(tmp_path: Path):
    artifact = _train_fixture_artifact(tmp_path / "phishing_pipeline.joblib")
    settings = _make_settings(artifact)
    app = create_app(settings=settings)

    with TestClient(app) as client:
        empty_res = client.post(
            "/internal/v1/predict",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"url": "   "},
        )
        assert empty_res.status_code == 422

        too_long_res = client.post(
            "/internal/v1/predict",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"url": "https://example.com/" + ("a" * 300)},
        )
        assert too_long_res.status_code == 422

        malformed_res = client.post(
            "/internal/v1/predict",
            headers={"X-Internal-API-Key": TEST_API_KEY},
            json={"wrong_field": "https://example.com"},
        )
        assert malformed_res.status_code == 422


def test_health_production_returns_503_when_model_unavailable(tmp_path: Path):
    settings = Settings(
        APP_ENV="production",
        INTERNAL_API_KEY=TEST_API_KEY,
        MODEL_PATH=str(tmp_path / "missing.joblib"),
        MAX_URL_LENGTH=256,
    )
    app = create_app(settings=settings)

    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 503
        assert res.json() == {
            "status": "degraded",
            "service": "phishguard-ai-ml-service",
            "model_available": False,
            "model_version": None,
            "model_metadata": None,
        }


def test_health_production_returns_200_when_model_available(tmp_path: Path):
    artifact = _train_fixture_artifact(tmp_path / "phishing_pipeline.joblib")
    settings = Settings(
        APP_ENV="production",
        INTERNAL_API_KEY=TEST_API_KEY,
        MODEL_PATH=str(artifact),
        MAX_URL_LENGTH=256,
    )
    app = create_app(settings=settings)

    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["model_available"] is True
        assert body["model_version"] == "tfidf-logreg-char-v1"
        assert isinstance(body["model_metadata"], dict)
        assert body["model_metadata"]["sample_count"] > 0


def test_health_development_preserves_200_degraded_when_model_unavailable(tmp_path: Path):
    settings = Settings(
        APP_ENV="development",
        INTERNAL_API_KEY=TEST_API_KEY,
        MODEL_PATH=str(tmp_path / "missing.joblib"),
        MAX_URL_LENGTH=256,
    )
    app = create_app(settings=settings)

    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        assert res.json() == {
            "status": "degraded",
            "service": "phishguard-ai-ml-service",
            "model_available": False,
            "model_version": None,
            "model_metadata": None,
        }
