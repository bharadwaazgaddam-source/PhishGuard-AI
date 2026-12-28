"""Securely download and verify trained ML model artifacts for Render deployment."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
from typing import Mapping
from urllib.parse import urlparse

import httpx

ML_SERVICE_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ARTIFACTS_DIR = ML_SERVICE_ROOT / "artifacts"
ARTIFACT_FILENAME = "phishing_pipeline.joblib"
METADATA_FILENAME = "phishing_pipeline.metadata.json"

EXPECTED_SCHEMA_VERSION = 1
MAX_ARTIFACT_BYTES = 50 * 1024 * 1024  # 50 MiB
MAX_METADATA_BYTES = 1 * 1024 * 1024   # 1 MiB
DEFAULT_TIMEOUT = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


class ArtifactProvisioningError(RuntimeError):
    """Raised when artifact configuration, download, hash, or metadata fails."""


def _validate_https_url(raw_url: str | None, env_name: str) -> str:
    if not isinstance(raw_url, str) or not raw_url.strip():
        raise ArtifactProvisioningError(f"Missing required environment variable: {env_name}.")

    cleaned = raw_url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise ArtifactProvisioningError(
            f"{env_name} must be a valid HTTPS URL."
        )
    if parsed.username or parsed.password:
        raise ArtifactProvisioningError(
            f"{env_name} must not contain embedded credentials."
        )
    return cleaned


def _validate_sha256(raw_hash: str | None, env_name: str) -> str:
    if not isinstance(raw_hash, str) or not raw_hash.strip():
        raise ArtifactProvisioningError(f"Missing required environment variable: {env_name}.")

    normalized = raw_hash.strip().lower()
    if not _SHA256_RE.match(normalized):
        raise ArtifactProvisioningError(
            f"{env_name} must be a 64-character hexadecimal SHA-256 digest."
        )
    return normalized


def _validate_metadata_bytes(raw_bytes: bytes) -> dict:
    try:
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ArtifactProvisioningError("Downloaded metadata is not valid UTF-8 JSON.") from exc

    if not isinstance(payload, dict):
        raise ArtifactProvisioningError("Downloaded metadata must be a JSON object.")

    if payload.get("schema_version") != EXPECTED_SCHEMA_VERSION:
        raise ArtifactProvisioningError(
            f"Metadata schema_version must be {EXPECTED_SCHEMA_VERSION}."
        )

    model_version = payload.get("model_version")
    if not isinstance(model_version, str) or not model_version.strip():
        raise ArtifactProvisioningError("Metadata is missing a valid model_version.")

    return payload


def _enforce_https_request(request: httpx.Request) -> None:
    if request.url.scheme.lower() != "https":
        raise ArtifactProvisioningError("Refusing non-HTTPS request or redirect.")
    if request.url.username or request.url.password:
        raise ArtifactProvisioningError(
            "Refusing request or redirect with embedded URL credentials."
        )


def _download_and_verify(
    client: httpx.Client,
    url: str,
    expected_sha256: str,
    max_bytes: int,
    temp_path: Path,
    label: str,
) -> int:
    hasher = hashlib.sha256()
    total_bytes = 0

    try:
        with client.stream("GET", url) as response:
            if response.status_code != 200:
                raise ArtifactProvisioningError(
                    f"Failed to download {label}: HTTP {response.status_code}."
                )

            content_length = response.headers.get("content-length")
            if content_length is not None:
                try:
                    declared = int(content_length)
                except ValueError as exc:
                    raise ArtifactProvisioningError(
                        f"Invalid Content-Length header for {label}."
                    ) from exc
                if declared > max_bytes:
                    raise ArtifactProvisioningError(
                        f"Declared size for {label} exceeds {max_bytes} bytes limit."
                    )

            with temp_path.open("wb") as handle:
                for chunk in response.iter_bytes(chunk_size=65536):
                    if not chunk:
                        continue
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise ArtifactProvisioningError(
                            f"Downloaded {label} exceeds {max_bytes} bytes limit."
                        )
                    hasher.update(chunk)
                    handle.write(chunk)
    except httpx.HTTPError as exc:
        raise ArtifactProvisioningError(
            f"Network error while downloading {label}: {type(exc).__name__}."
        ) from exc

    if total_bytes == 0:
        raise ArtifactProvisioningError(f"Downloaded {label} is empty.")

    actual_sha256 = hasher.hexdigest().lower()
    if not hmac.compare_digest(actual_sha256, expected_sha256):
        raise ArtifactProvisioningError(f"SHA-256 verification failed for {label}.")

    return total_bytes


def provision_artifacts(
    env: Mapping[str, str] | None = None,
    *,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    transport: httpx.BaseTransport | None = None,
    timeout: httpx.Timeout = DEFAULT_TIMEOUT,
) -> dict[str, str | int]:
    """
    Download, verify, and atomically install `phishing_pipeline.joblib` and
    `phishing_pipeline.metadata.json` into `artifacts_dir`.
    """
    source_env = os.environ if env is None else env

    artifact_url = _validate_https_url(
        source_env.get("MODEL_ARTIFACT_URL"), "MODEL_ARTIFACT_URL"
    )
    metadata_url = _validate_https_url(
        source_env.get("MODEL_METADATA_URL"), "MODEL_METADATA_URL"
    )
    artifact_sha256 = _validate_sha256(
        source_env.get("MODEL_ARTIFACT_SHA256"), "MODEL_ARTIFACT_SHA256"
    )
    metadata_sha256 = _validate_sha256(
        source_env.get("MODEL_METADATA_SHA256"), "MODEL_METADATA_SHA256"
    )

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    dest_artifact = artifacts_dir / ARTIFACT_FILENAME
    dest_metadata = artifacts_dir / METADATA_FILENAME

    tmp_artifact_fd, tmp_artifact_raw = tempfile.mkstemp(
        prefix=".tmp_model_", suffix=".joblib", dir=str(artifacts_dir)
    )
    tmp_metadata_fd, tmp_metadata_raw = tempfile.mkstemp(
        prefix=".tmp_meta_", suffix=".json", dir=str(artifacts_dir)
    )
    os.close(tmp_artifact_fd)
    os.close(tmp_metadata_fd)

    tmp_artifact = Path(tmp_artifact_raw)
    tmp_metadata = Path(tmp_metadata_raw)
    backup_artifact: Path | None = None
    backup_metadata: Path | None = None

    try:
        client_kwargs: dict = {
            "timeout": timeout,
            "follow_redirects": True,
            "event_hooks": {"request": [_enforce_https_request]},
        }
        if transport is not None:
            client_kwargs["transport"] = transport

        with httpx.Client(**client_kwargs) as client:
            artifact_bytes = _download_and_verify(
                client,
                artifact_url,
                artifact_sha256,
                MAX_ARTIFACT_BYTES,
                tmp_artifact,
                ARTIFACT_FILENAME,
            )
            metadata_bytes = _download_and_verify(
                client,
                metadata_url,
                metadata_sha256,
                MAX_METADATA_BYTES,
                tmp_metadata,
                METADATA_FILENAME,
            )

        metadata_payload = _validate_metadata_bytes(tmp_metadata.read_bytes())

        if dest_artifact.exists():
            bk_art_fd, bk_art_raw = tempfile.mkstemp(
                prefix=".bak_model_", suffix=".joblib", dir=str(artifacts_dir)
            )
            os.close(bk_art_fd)
            backup_artifact = Path(bk_art_raw)
            shutil.copy2(dest_artifact, backup_artifact)

        if dest_metadata.exists():
            bk_meta_fd, bk_meta_raw = tempfile.mkstemp(
                prefix=".bak_meta_", suffix=".json", dir=str(artifacts_dir)
            )
            os.close(bk_meta_fd)
            backup_metadata = Path(bk_meta_raw)
            shutil.copy2(dest_metadata, backup_metadata)

        try:
            os.replace(tmp_artifact, dest_artifact)
            os.replace(tmp_metadata, dest_metadata)
        except OSError as exc:
            if backup_artifact is not None and backup_artifact.exists():
                os.replace(backup_artifact, dest_artifact)
            else:
                dest_artifact.unlink(missing_ok=True)

            if backup_metadata is not None and backup_metadata.exists():
                os.replace(backup_metadata, dest_metadata)
            else:
                dest_metadata.unlink(missing_ok=True)

            raise ArtifactProvisioningError(
                "Failed to atomically install verified model artifacts."
            ) from exc

        return {
            "status": "provisioned",
            "artifact_file": ARTIFACT_FILENAME,
            "metadata_file": METADATA_FILENAME,
            "artifact_bytes": artifact_bytes,
            "metadata_bytes": metadata_bytes,
            "model_version": str(metadata_payload["model_version"]),
        }
    finally:
        for leftover in (tmp_artifact, tmp_metadata, backup_artifact, backup_metadata):
            if leftover is not None and leftover.exists():
                leftover.unlink(missing_ok=True)


def main() -> int:
    try:
        summary = provision_artifacts()
    except ArtifactProvisioningError as exc:
        print(f"Artifact provisioning failed: {exc}", file=sys.stderr)
        return 1

    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
