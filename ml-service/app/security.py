"""Internal API-key authentication for service-to-service endpoints."""

import secrets
from fastapi import Header, HTTPException, Request, status


def verify_internal_api_key(
    request: Request,
    x_internal_api_key: str | None = Header(default=None, alias="X-Internal-API-Key"),
) -> None:
    """
    Verify `X-Internal-API-Key` using constant-time comparison.
    Never logs or echoes the supplied or configured API key.
    """
    settings = getattr(request.app.state, "settings", None)
    expected_key = getattr(settings, "internal_api_key", None)

    if not expected_key or not x_internal_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid internal API key.",
        )

    if not secrets.compare_digest(
        x_internal_api_key.encode("utf-8"),
        expected_key.encode("utf-8"),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid internal API key.",
        )
