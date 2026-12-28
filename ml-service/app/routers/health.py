"""Public health endpoint reporting service and model availability."""

from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse
from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def get_health(request: Request) -> HealthResponse | JSONResponse:
    """
    Return service health and whether a trained ML model artifact is loaded.
    In production, returns HTTP 503 when no model is loaded so platform health
    checks do not mark a degraded service healthy.
    Never exposes internal API keys, file paths, or environment configuration.
    """
    bundle = getattr(request.app.state, "model_bundle", None)
    if bundle is None:
        payload = HealthResponse(
            status="degraded",
            model_available=False,
            model_version=None,
            model_metadata=None,
        )
        settings = getattr(request.app.state, "settings", None)
        if getattr(settings, "app_env", "") == "production":
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content=payload.model_dump(),
            )
        return payload

    meta = bundle.metadata
    safe_metadata = {
        "model_type": meta.get("model_type"),
        "trained_at": meta.get("trained_at"),
        "sample_count": meta.get("sample_count"),
        "evaluation_note": meta.get("evaluation_note"),
        "evaluation": meta.get("evaluation"),
    }

    return HealthResponse(
        status="ok",
        model_available=True,
        model_version=str(meta.get("model_version")),
        model_metadata=safe_metadata,
    )
