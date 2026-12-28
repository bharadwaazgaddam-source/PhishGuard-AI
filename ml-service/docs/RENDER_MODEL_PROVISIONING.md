# Render ML Model Artifact Provisioning

The trained model files (`ml-service/artifacts/phishing_pipeline.joblib` and `ml-service/artifacts/phishing_pipeline.metadata.json`) are intentionally Git-ignored and excluded from Docker build contexts. On Render, `ml-service/scripts/fetch_model.py` downloads and verifies both files during the build step.

## 1. Host Artifacts in a Versioned GitHub Release

1. Train and verify the model locally (`ml-service/artifacts/phishing_pipeline.joblib` and `ml-service/artifacts/phishing_pipeline.metadata.json`).
2. Create a versioned GitHub Release (for example, `ml-model-v1.0.0`) and attach both artifact files as release assets.
3. Copy the HTTPS download URLs for both release assets.

## 2. Calculate SHA-256 Checksums Locally

Run on Windows PowerShell from `ml-service/`:

```powershell
Get-FileHash artifacts\phishing_pipeline.joblib -Algorithm SHA256
Get-FileHash artifacts\phishing_pipeline.metadata.json -Algorithm SHA256
```

Or on Linux/macOS:

```bash
sha256sum artifacts/phishing_pipeline.joblib artifacts/phishing_pipeline.metadata.json
```

## 3. Configure Render Environment Variables

Set these variables on the Render FastAPI (`ml-service`) service (configured in the repository-root `render.yaml` Blueprint with `rootDir: ml-service`):

- `APP_ENV`: `production`
- `INTERNAL_API_KEY`: Shared secret (minimum 16 characters, matching Express `INTERNAL_API_KEY`)
- `MODEL_ARTIFACT_URL`: HTTPS URL to `phishing_pipeline.joblib`
- `MODEL_METADATA_URL`: HTTPS URL to `phishing_pipeline.metadata.json`
- `MODEL_ARTIFACT_SHA256`: 64-character hex SHA-256 digest of `phishing_pipeline.joblib`
- `MODEL_METADATA_SHA256`: 64-character hex SHA-256 digest of `phishing_pipeline.metadata.json`
- `MODEL_PATH`: `artifacts/phishing_pipeline.joblib`

`PORT` is injected automatically by Render at runtime—do not hardcode it.

## 4. Render Build, Start & Health Check Commands

With **Root Directory** set to `ml-service` (native Python runtime, not Docker):

- **Build Command:**
  ```bash
  pip install -r requirements.txt && python scripts/fetch_model.py
  ```
- **Start Command:**
  ```bash
  uvicorn app.main:get_app --factory --host 0.0.0.0 --port $PORT
  ```
- **Health Check Path:** `/health`

If `fetch_model.py` fails (missing env var, non-HTTPS URL/redirect, SHA-256 mismatch, oversized file, or invalid metadata), it exits with code `1` and fails the Render build rather than deploying without a verified model. At runtime in production (`APP_ENV=production`), `GET /health` returns HTTP `200` only when the model is loaded and HTTP `503` if the model is unavailable.
