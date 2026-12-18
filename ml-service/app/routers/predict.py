"""Internal ML prediction endpoint protected by X-Internal-API-Key."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from app.ml.pipeline import predict_url
from app.schemas.predict import PredictRequest, PredictResponse
from app.security import verify_internal_api_key

router = APIRouter(prefix="/internal/v1", tags=["prediction"])


@router.post(
    "/predict",
    response_model=PredictResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
def predict_url_endpoint(payload: PredictRequest, request: Request) -> PredictResponse:
    """
    Run deterministic TF-IDF + Logistic Regression classification on a URL string.
    Zero-execution policy: processes URL as text only; never fetches or resolves DNS.
    """
    settings = getattr(request.app.state, "settings", None)
    max_len = getattr(settings, "max_url_length", 2048)
    if len(payload.url) > max_len:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"URL exceeds maximum allowed length of {max_len} characters.",
        )

    bundle = getattr(request.app.state, "model_bundle", None)
    if bundle is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Trained phishing model artifact is unavailable.",
        )

    result = predict_url(bundle, payload.url)
    return PredictResponse(**result)
