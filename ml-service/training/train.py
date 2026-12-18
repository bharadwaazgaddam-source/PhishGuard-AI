"""Reproducible CLI entry point to train and persist the phishing URL baseline model."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
import sys
from typing import Any

from app.ml.pipeline import (
    DEFAULT_RANDOM_SEED,
    MODEL_VERSION,
    DatasetValidationError,
    save_model_bundle,
    train_model,
)

ML_SERVICE_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ARTIFACT_PATH = ML_SERVICE_ROOT / "artifacts" / "phishing_pipeline.joblib"


def load_records_from_file(dataset_path: Path) -> list[dict[str, Any]]:
    """Load `{url, label}` records from a local CSV or JSONL file."""
    if not dataset_path.exists() or not dataset_path.is_file():
        raise FileNotFoundError(f"Dataset file not found: {dataset_path}")

    suffix = dataset_path.suffix.lower()
    if suffix == ".csv":
        with dataset_path.open("r", encoding="utf-8", newline="") as handle:
            reader = csv.DictReader(handle)
            return [dict(row) for row in reader]

    if suffix == ".jsonl":
        records: list[dict[str, Any]] = []
        with dataset_path.open("r", encoding="utf-8") as handle:
            for line_num, line in enumerate(handle, start=1):
                stripped = line.strip()
                if not stripped:
                    continue
                try:
                    records.append(json.loads(stripped))
                except json.JSONDecodeError as exc:
                    raise DatasetValidationError(
                        f"Invalid JSON on line {line_num} of {dataset_path.name}"
                    ) from exc
        return records

    raise DatasetValidationError(
        f"Unsupported dataset format '{suffix}'. Use .csv or .jsonl."
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Train the PhishGuard-AI TF-IDF + Logistic Regression URL classifier."
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        required=True,
        help="Path to a labelled CSV or JSONL dataset with 'url' and 'label' fields.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_ARTIFACT_PATH,
        help="Destination path for the trained .joblib model artifact.",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=DEFAULT_RANDOM_SEED,
        help="Random seed for reproducible training and splitting.",
    )
    parser.add_argument(
        "--version",
        type=str,
        default=MODEL_VERSION,
        help="Model version string stored in artifact metadata.",
    )
    args = parser.parse_args(argv)

    try:
        records = load_records_from_file(args.dataset)
        bundle = train_model(
            records,
            dataset_source=args.dataset.name,
            random_seed=args.seed,
            model_version=args.version,
        )
        saved_path = save_model_bundle(bundle, args.output)
    except (FileNotFoundError, DatasetValidationError) as exc:
        print(f"Training aborted: {exc}", file=sys.stderr)
        return 1

    print(
        json.dumps(
            {
                "status": "trained",
                "artifact": str(saved_path),
                "model_version": bundle.metadata["model_version"],
                "sample_count": bundle.metadata["sample_count"],
                "evaluation_note": bundle.metadata["evaluation_note"],
                "evaluation": bundle.metadata["evaluation"],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
