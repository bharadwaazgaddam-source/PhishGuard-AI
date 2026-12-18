"""Unit tests for the Scikit-learn TF-IDF + Logistic Regression pipeline and training CLI."""

from pathlib import Path
import pytest

from app.ml.pipeline import (
    DatasetValidationError,
    ModelIncompatibleError,
    ModelUnavailableError,
    load_model_bundle,
    predict_url,
    save_model_bundle,
    train_model,
    validate_and_clean_records,
)
from training.train import load_records_from_file, main as train_cli_main

FIXTURE_CSV = Path(__file__).resolve().parent / "fixtures" / "sample_urls.csv"


def test_validate_and_clean_records_handles_duplicates_and_rejects_bad_data():
    records = [
        {"url": "https://a.example", "label": "safe"},
        {"url": "https://a.example", "label": "safe"},  # exact duplicate
        {"url": "http://b.example/login", "label": "phishing"},
    ]
    urls, labels, stats = validate_and_clean_records(records)
    assert len(urls) == 2
    assert labels == ["safe", "phishing"]
    assert stats["duplicates_removed"] == 1

    with pytest.raises(DatasetValidationError, match="invalid label"):
        validate_and_clean_records([{"url": "https://a.example", "label": "malware"}])

    with pytest.raises(DatasetValidationError, match="missing a non-empty 'url'"):
        validate_and_clean_records([{"url": "   ", "label": "safe"}])

    with pytest.raises(DatasetValidationError, match="Conflicting labels"):
        validate_and_clean_records(
            [
                {"url": "https://a.example", "label": "safe"},
                {"url": "https://a.example", "label": "phishing"},
            ]
        )


def test_train_model_produces_reproducible_metrics_and_artifact(tmp_path: Path):
    records = load_records_from_file(FIXTURE_CSV)
    bundle_a = train_model(records, dataset_source="fixture:sample_urls.csv", random_seed=42)
    bundle_b = train_model(records, dataset_source="fixture:sample_urls.csv", random_seed=42)

    assert bundle_a.metadata["evaluation"] is not None
    for metric in ("accuracy", "precision", "recall", "f1_score", "confusion_matrix"):
        assert metric in bundle_a.metadata["evaluation"]

    pred_a = predict_url(bundle_a, "http://192.0.2.99/login/verify")
    pred_b = predict_url(bundle_b, "http://192.0.2.99/login/verify")
    assert pred_a == pred_b
    assert pred_a["predicted_label"] in ("safe", "phishing")
    assert set(pred_a["class_probabilities"].keys()) == {"safe", "phishing"}

    artifact_path = tmp_path / "model.joblib"
    save_model_bundle(bundle_a, artifact_path)
    loaded = load_model_bundle(artifact_path)
    assert loaded.metadata["model_version"] == bundle_a.metadata["model_version"]
    assert predict_url(loaded, "http://192.0.2.99/login/verify") == pred_a


def test_small_dataset_reports_evaluation_limitation():
    small_records = [
        {"url": "https://intranet.example", "label": "safe"},
        {"url": "https://docs.example", "label": "safe"},
        {"url": "http://192.0.2.1/login", "label": "phishing"},
        {"url": "http://192.0.2.2/verify", "label": "phishing"},
    ]
    bundle = train_model(small_records, dataset_source="small-unit-fixture")
    assert bundle.metadata["evaluation"] is None
    assert "too small" in bundle.metadata["evaluation_note"].lower()


def test_missing_and_incompatible_artifacts_raise_explicit_errors(tmp_path: Path):
    missing_path = tmp_path / "does_not_exist.joblib"
    with pytest.raises(ModelUnavailableError):
        load_model_bundle(missing_path)

    bad_file = tmp_path / "corrupt.joblib"
    bad_file.write_text("not-a-joblib-bundle", encoding="utf-8")
    with pytest.raises(ModelIncompatibleError):
        load_model_bundle(bad_file)


def test_training_cli_runs_with_fixture_and_fails_on_missing_dataset(tmp_path: Path):
    out_path = tmp_path / "cli_model.joblib"
    exit_ok = train_cli_main(["--dataset", str(FIXTURE_CSV), "--output", str(out_path)])
    assert exit_ok == 0
    assert out_path.exists()
    assert out_path.with_suffix(".metadata.json").exists()

    exit_fail = train_cli_main(["--dataset", str(tmp_path / "missing.csv"), "--output", str(out_path)])
    assert exit_fail == 1
