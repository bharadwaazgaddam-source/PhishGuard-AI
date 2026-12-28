"""Tests for secure ML model artifact provisioning (`scripts/fetch_model.py`)."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

import httpx
import pytest

from scripts import fetch_model
from scripts.fetch_model import (
    ARTIFACT_FILENAME,
    METADATA_FILENAME,
    ArtifactProvisioningError,
    provision_artifacts,
)


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _valid_metadata_bytes() -> bytes:
    return json.dumps(
        {
            "schema_version": 1,
            "model_version": "tfidf-logreg-char-v1",
            "model_type": "TfidfVectorizer(char_wb, 3-5) + LogisticRegression",
        }
    ).encode("utf-8")


def _make_mock_transport(
    artifact_bytes: bytes,
    metadata_bytes: bytes,
    *,
    artifact_status: int = 200,
    metadata_status: int = 200,
    artifact_headers: dict[str, str] | None = None,
) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith(".joblib"):
            return httpx.Response(
                artifact_status,
                content=artifact_bytes,
                headers=artifact_headers,
            )
        if request.url.path.endswith(".metadata.json"):
            return httpx.Response(metadata_status, content=metadata_bytes)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def _base_env(artifact_bytes: bytes, metadata_bytes: bytes) -> dict[str, str]:
    return {
        "MODEL_ARTIFACT_URL": "https://artifacts.example.invalid/v1/phishing_pipeline.joblib",
        "MODEL_METADATA_URL": "https://artifacts.example.invalid/v1/phishing_pipeline.metadata.json",
        "MODEL_ARTIFACT_SHA256": _sha256_hex(artifact_bytes),
        "MODEL_METADATA_SHA256": _sha256_hex(metadata_bytes),
    }


def test_provision_artifacts_success_and_atomic_write(tmp_path: Path):
    artifact_bytes = b"fake-joblib-payload-for-test"
    metadata_bytes = _valid_metadata_bytes()
    transport = _make_mock_transport(artifact_bytes, metadata_bytes)

    summary = provision_artifacts(
        _base_env(artifact_bytes, metadata_bytes),
        artifacts_dir=tmp_path,
        transport=transport,
    )

    assert summary["status"] == "provisioned"
    assert summary["model_version"] == "tfidf-logreg-char-v1"
    assert (tmp_path / ARTIFACT_FILENAME).read_bytes() == artifact_bytes
    assert (tmp_path / METADATA_FILENAME).read_bytes() == metadata_bytes
    assert list(tmp_path.glob(".tmp_*")) == []


def test_provision_artifacts_rejects_missing_and_invalid_env(tmp_path: Path):
    artifact_bytes = b"payload"
    metadata_bytes = _valid_metadata_bytes()
    valid_env = _base_env(artifact_bytes, metadata_bytes)

    for key in (
        "MODEL_ARTIFACT_URL",
        "MODEL_METADATA_URL",
        "MODEL_ARTIFACT_SHA256",
        "MODEL_METADATA_SHA256",
    ):
        broken = dict(valid_env)
        broken.pop(key)
        with pytest.raises(ArtifactProvisioningError, match=key):
            provision_artifacts(broken, artifacts_dir=tmp_path)

    bad_hash_env = dict(valid_env, MODEL_ARTIFACT_SHA256="not-a-sha256")
    with pytest.raises(ArtifactProvisioningError, match="SHA-256"):
        provision_artifacts(bad_hash_env, artifacts_dir=tmp_path)


def test_provision_artifacts_rejects_http_urls(tmp_path: Path):
    artifact_bytes = b"payload"
    metadata_bytes = _valid_metadata_bytes()
    env = _base_env(artifact_bytes, metadata_bytes)
    env["MODEL_ARTIFACT_URL"] = "http://artifacts.example.invalid/phishing_pipeline.joblib"

    with pytest.raises(ArtifactProvisioningError, match="HTTPS"):
        provision_artifacts(env, artifacts_dir=tmp_path)


def test_provision_artifacts_preserves_existing_on_sha256_mismatch(tmp_path: Path):
    existing_artifact = tmp_path / ARTIFACT_FILENAME
    existing_meta = tmp_path / METADATA_FILENAME
    existing_artifact.write_bytes(b"existing-good-model")
    existing_meta.write_bytes(b'{"schema_version":1,"model_version":"old"}')

    downloaded_artifact = b"tampered-model"
    metadata_bytes = _valid_metadata_bytes()
    env = _base_env(b"expected-different-bytes", metadata_bytes)
    transport = _make_mock_transport(downloaded_artifact, metadata_bytes)

    with pytest.raises(ArtifactProvisioningError, match="SHA-256 verification failed"):
        provision_artifacts(env, artifacts_dir=tmp_path, transport=transport)

    assert existing_artifact.read_bytes() == b"existing-good-model"
    assert existing_meta.read_bytes() == b'{"schema_version":1,"model_version":"old"}'
    assert list(tmp_path.glob(".tmp_*")) == []


def test_provision_artifacts_preserves_existing_on_invalid_metadata(tmp_path: Path):
    existing_artifact = tmp_path / ARTIFACT_FILENAME
    existing_meta = tmp_path / METADATA_FILENAME
    existing_artifact.write_bytes(b"existing-good-model")
    existing_meta.write_bytes(b'{"schema_version":1,"model_version":"old"}')

    artifact_bytes = b"valid-model-bytes"
    bad_metadata = json.dumps({"schema_version": 999, "model_version": ""}).encode("utf-8")
    env = _base_env(artifact_bytes, bad_metadata)
    transport = _make_mock_transport(artifact_bytes, bad_metadata)

    with pytest.raises(ArtifactProvisioningError, match="schema_version"):
        provision_artifacts(env, artifacts_dir=tmp_path, transport=transport)

    assert existing_artifact.read_bytes() == b"existing-good-model"
    assert existing_meta.read_bytes() == b'{"schema_version":1,"model_version":"old"}'
    assert list(tmp_path.glob(".tmp_*")) == []


def test_provision_artifacts_rejects_oversized_downloads(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(fetch_model, "MAX_ARTIFACT_BYTES", 16)
    artifact_bytes = b"x" * 32
    metadata_bytes = _valid_metadata_bytes()
    env = _base_env(artifact_bytes, metadata_bytes)
    transport = _make_mock_transport(artifact_bytes, metadata_bytes)

    with pytest.raises(ArtifactProvisioningError, match="exceeds 16 bytes limit"):
        provision_artifacts(env, artifacts_dir=tmp_path, transport=transport)

    assert not (tmp_path / ARTIFACT_FILENAME).exists()
    assert not (tmp_path / METADATA_FILENAME).exists()
    assert list(tmp_path.glob(".tmp_*")) == []


def test_provision_artifacts_rejects_http_redirect_downgrade(tmp_path: Path):
    artifact_bytes = b"payload"
    metadata_bytes = _valid_metadata_bytes()
    env = _base_env(artifact_bytes, metadata_bytes)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={"Location": "http://insecure.example.invalid/phishing_pipeline.joblib"},
        )

    with pytest.raises(ArtifactProvisioningError, match="non-HTTPS"):
        provision_artifacts(
            env,
            artifacts_dir=tmp_path,
            transport=httpx.MockTransport(handler),
        )

    assert not (tmp_path / ARTIFACT_FILENAME).exists()
    assert list(tmp_path.glob(".tmp_*")) == []


def test_provision_artifacts_rejects_redirect_with_embedded_credentials(tmp_path: Path):
    artifact_bytes = b"payload"
    metadata_bytes = _valid_metadata_bytes()
    env = _base_env(artifact_bytes, metadata_bytes)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={
                "Location": "https://user:secret@artifacts.example.invalid/phishing_pipeline.joblib"
            },
        )

    with pytest.raises(ArtifactProvisioningError, match="embedded URL credentials"):
        provision_artifacts(
            env,
            artifacts_dir=tmp_path,
            transport=httpx.MockTransport(handler),
        )

    assert not (tmp_path / ARTIFACT_FILENAME).exists()
    assert list(tmp_path.glob(".tmp_*")) == []


@pytest.mark.parametrize("fail_on_call", [1, 2])
def test_provision_artifacts_rolls_back_on_replace_failure_with_existing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, fail_on_call: int
):
    existing_artifact = tmp_path / ARTIFACT_FILENAME
    existing_meta = tmp_path / METADATA_FILENAME
    existing_artifact.write_bytes(b"original-model")
    existing_meta.write_bytes(b'{"schema_version":1,"model_version":"orig"}')

    new_artifact = b"new-model"
    new_meta = _valid_metadata_bytes()
    env = _base_env(new_artifact, new_meta)
    transport = _make_mock_transport(new_artifact, new_meta)

    real_replace = os.replace
    calls = 0

    def flaky_replace(src, dst):
        nonlocal calls
        calls += 1
        if calls == fail_on_call:
            raise OSError("Simulated replace failure")
        return real_replace(src, dst)

    monkeypatch.setattr(fetch_model.os, "replace", flaky_replace)

    with pytest.raises(ArtifactProvisioningError, match="atomically"):
        provision_artifacts(env, artifacts_dir=tmp_path, transport=transport)

    assert existing_artifact.read_bytes() == b"original-model"
    assert existing_meta.read_bytes() == b'{"schema_version":1,"model_version":"orig"}'
    assert list(tmp_path.glob(".tmp_*")) == []
    assert list(tmp_path.glob(".bak_*")) == []


@pytest.mark.parametrize("fail_on_call", [1, 2])
def test_provision_artifacts_leaves_no_partial_files_on_replace_failure_without_existing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, fail_on_call: int
):
    new_artifact = b"new-model"
    new_meta = _valid_metadata_bytes()
    env = _base_env(new_artifact, new_meta)
    transport = _make_mock_transport(new_artifact, new_meta)

    real_replace = os.replace
    calls = 0

    def flaky_replace(src, dst):
        nonlocal calls
        calls += 1
        if calls == fail_on_call:
            raise OSError("Simulated replace failure")
        return real_replace(src, dst)

    monkeypatch.setattr(fetch_model.os, "replace", flaky_replace)

    with pytest.raises(ArtifactProvisioningError, match="atomically"):
        provision_artifacts(env, artifacts_dir=tmp_path, transport=transport)

    assert not (tmp_path / ARTIFACT_FILENAME).exists()
    assert not (tmp_path / METADATA_FILENAME).exists()
    assert list(tmp_path.glob(".tmp_*")) == []
    assert list(tmp_path.glob(".bak_*")) == []
