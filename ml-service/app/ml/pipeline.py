"""Deterministic Scikit-learn TF-IDF + Logistic Regression phishing URL pipeline."""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Iterable

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

ARTIFACT_SCHEMA_VERSION = 1
DEFAULT_RANDOM_SEED = 42
MODEL_VERSION = "tfidf-logreg-char-v1"
ALLOWED_LABELS = ("safe", "phishing")


class DatasetValidationError(ValueError):
    """Raised when training data fails schema, label, or integrity checks."""


class ModelUnavailableError(RuntimeError):
    """Raised when no trained model artifact is present."""


class ModelIncompatibleError(RuntimeError):
    """Raised when a model artifact is corrupt or has incompatible metadata."""


@dataclass
class ModelBundle:
    """Container for a trained Scikit-learn Pipeline and its provenance metadata."""

    pipeline: Pipeline
    metadata: dict[str, Any]


def validate_and_clean_records(
    records: Iterable[dict[str, Any]],
) -> tuple[list[str], list[str], dict[str, int]]:
    """
    Validate raw `{url, label}` records, check for missing values/invalid labels,
    detect conflicting labels, and deduplicate identical `(url, label)` pairs.
    """
    raw_count = 0
    seen_url_to_label: dict[str, str] = {}
    urls: list[str] = []
    labels: list[str] = []
    duplicates_removed = 0

    for idx, row in enumerate(records):
        raw_count += 1
        if not isinstance(row, dict):
            raise DatasetValidationError(f"Row {idx} is not a mapping.")

        raw_url = row.get("url")
        raw_label = row.get("label")

        if not isinstance(raw_url, str) or not raw_url.strip():
            raise DatasetValidationError(f"Row {idx} is missing a non-empty 'url'.")
        if not isinstance(raw_label, str) or not raw_label.strip():
            raise DatasetValidationError(f"Row {idx} is missing a non-empty 'label'.")

        url = raw_url.strip()
        label = raw_label.strip().lower()

        if label not in ALLOWED_LABELS:
            raise DatasetValidationError(
                f"Row {idx} has invalid label '{raw_label}'. Allowed: {ALLOWED_LABELS}."
            )

        if url in seen_url_to_label:
            if seen_url_to_label[url] != label:
                raise DatasetValidationError(
                    f"Conflicting labels for duplicate URL at row {idx}."
                )
            duplicates_removed += 1
            continue

        seen_url_to_label[url] = label
        urls.append(url)
        labels.append(label)

    if not urls:
        raise DatasetValidationError("Dataset contains no valid training records.")

    counts = Counter(labels)
    if len(counts) < 2:
        raise DatasetValidationError(
            "Dataset must contain samples from both 'safe' and 'phishing' classes."
        )

    stats = {
        "raw_count": raw_count,
        "clean_count": len(urls),
        "duplicates_removed": duplicates_removed,
        "class_distribution": dict(counts),
    }
    return urls, labels, stats


def build_pipeline(random_seed: int = DEFAULT_RANDOM_SEED) -> Pipeline:
    """Build a character-level TF-IDF + Logistic Regression pipeline for URL strings."""
    return Pipeline(
        steps=[
            (
                "tfidf",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    lowercase=True,
                    min_df=1,
                    max_features=50000,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    random_state=random_seed,
                    max_iter=1000,
                    class_weight="balanced",
                ),
            ),
        ]
    )


def train_model(
    records: Iterable[dict[str, Any]],
    *,
    dataset_source: str,
    random_seed: int = DEFAULT_RANDOM_SEED,
    test_size: float = 0.2,
    model_version: str = MODEL_VERSION,
) -> ModelBundle:
    """
    Train the phishing URL classifier reproducibly and compute genuine evaluation
    metrics on a stratified held-out test split when dataset size permits.
    """
    if not dataset_source or not dataset_source.strip():
        raise DatasetValidationError("dataset_source must be provided.")

    urls, labels, stats = validate_and_clean_records(records)
    class_counts = stats["class_distribution"]
    min_class_count = min(class_counts.values())
    total_count = stats["clean_count"]

    evaluation: dict[str, Any] | None = None
    evaluation_note: str

    # Require enough samples for a meaningful stratified split (>=10 total, >=2 per class)
    test_count = int(round(total_count * test_size))
    can_stratify = (
        total_count >= 10
        and min_class_count >= 2
        and test_count >= len(ALLOWED_LABELS)
        and (total_count - test_count) >= len(ALLOWED_LABELS)
    )

    if can_stratify:
        x_train, x_test, y_train, y_test = train_test_split(
            urls,
            labels,
            test_size=test_size,
            random_state=random_seed,
            stratify=labels,
        )
        eval_pipeline = build_pipeline(random_seed=random_seed)
        eval_pipeline.fit(x_train, y_train)
        y_pred = eval_pipeline.predict(x_test)

        evaluation = {
            "split": "stratified_holdout",
            "train_samples": len(x_train),
            "test_samples": len(x_test),
            "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
            "precision": round(
                float(precision_score(y_test, y_pred, pos_label="phishing", zero_division=0)),
                4,
            ),
            "recall": round(
                float(recall_score(y_test, y_pred, pos_label="phishing", zero_division=0)),
                4,
            ),
            "f1_score": round(
                float(f1_score(y_test, y_pred, pos_label="phishing", zero_division=0)),
                4,
            ),
            "confusion_matrix_labels": list(ALLOWED_LABELS),
            "confusion_matrix": confusion_matrix(
                y_test, y_pred, labels=list(ALLOWED_LABELS)
            ).tolist(),
            "classification_report": classification_report(
                y_test, y_pred, labels=list(ALLOWED_LABELS), zero_division=0, output_dict=True
            ),
        }
        evaluation_note = "Evaluated on stratified held-out test split."
    else:
        evaluation_note = (
            "Dataset too small for a statistically meaningful stratified held-out evaluation."
        )

    final_pipeline = build_pipeline(random_seed=random_seed)
    final_pipeline.fit(urls, labels)

    metadata: dict[str, Any] = {
        "schema_version": ARTIFACT_SCHEMA_VERSION,
        "model_version": model_version,
        "model_type": "TfidfVectorizer(char_wb, 3-5) + LogisticRegression",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "random_seed": random_seed,
        "dataset_source": dataset_source.strip(),
        "sample_count": total_count,
        "duplicates_removed": stats["duplicates_removed"],
        "class_distribution": class_counts,
        "feature_config": {
            "analyzer": "char_wb",
            "ngram_range": [3, 5],
            "lowercase": True,
            "max_features": 50000,
        },
        "evaluation": evaluation,
        "evaluation_note": evaluation_note,
    }

    return ModelBundle(pipeline=final_pipeline, metadata=metadata)


def save_model_bundle(bundle: ModelBundle, artifact_path: Path) -> Path:
    """Persist trained pipeline and metadata atomically via joblib + companion JSON."""
    artifact_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schema_version": ARTIFACT_SCHEMA_VERSION,
        "pipeline": bundle.pipeline,
        "metadata": bundle.metadata,
    }
    joblib.dump(payload, artifact_path)

    meta_path = artifact_path.with_suffix(".metadata.json")
    meta_path.write_text(json.dumps(bundle.metadata, indent=2), encoding="utf-8")
    return artifact_path


def load_model_bundle(artifact_path: Path) -> ModelBundle:
    """Load and validate a persisted joblib model bundle."""
    if not artifact_path.exists() or not artifact_path.is_file():
        raise ModelUnavailableError("Trained model artifact is not available.")

    try:
        payload = joblib.load(artifact_path)
    except Exception as exc:
        raise ModelIncompatibleError("Failed to load model artifact.") from exc

    if not isinstance(payload, dict):
        raise ModelIncompatibleError("Model artifact has invalid format.")

    if payload.get("schema_version") != ARTIFACT_SCHEMA_VERSION:
        raise ModelIncompatibleError("Model artifact schema version is incompatible.")

    pipeline = payload.get("pipeline")
    metadata = payload.get("metadata")
    if pipeline is None or not hasattr(pipeline, "predict") or not isinstance(metadata, dict):
        raise ModelIncompatibleError("Model artifact is missing pipeline or metadata.")

    if not metadata.get("model_version"):
        raise ModelIncompatibleError("Model artifact metadata is missing model_version.")

    return ModelBundle(pipeline=pipeline, metadata=metadata)


def predict_url(bundle: ModelBundle, url: str) -> dict[str, Any]:
    """
    Classify a URL string locally as text only.
    Never fetches, crawls, renders, or resolves DNS for the URL.
    """
    predicted_label = str(bundle.pipeline.predict([url])[0])
    class_probabilities: dict[str, float] | None = None
    confidence: float | None = None

    if hasattr(bundle.pipeline, "predict_proba"):
        probs = bundle.pipeline.predict_proba([url])[0]
        classes = [str(c) for c in bundle.pipeline.classes_]
        class_probabilities = {
            cls: round(float(prob), 4) for cls, prob in zip(classes, probs)
        }
        confidence = class_probabilities.get(predicted_label)

    return {
        "predicted_label": predicted_label,
        "confidence": confidence,
        "class_probabilities": class_probabilities,
        "model_version": str(bundle.metadata["model_version"]),
    }
