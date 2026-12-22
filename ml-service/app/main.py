"""FastAPI application factory for the PhishGuard-AI ML & Inspection Service."""

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from app.config import Settings, load_settings
from app.ml.pipeline import (
    ModelIncompatibleError,
    ModelUnavailableError,
    load_model_bundle,
)
from app.routers import analyze_router, health_router, predict_router

logger = logging.getLogger("phishguard.ml")


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings or load_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = resolved_settings
        app.state.model_bundle = None
        artifact_path = resolved_settings.resolved_model_path()
        try:
            app.state.model_bundle = load_model_bundle(artifact_path)
            logger.info(
                "Loaded phishing ML model version=%s",
                app.state.model_bundle.metadata.get("model_version"),
            )
        except ModelUnavailableError:
            logger.warning("No trained model artifact found; ML predictions unavailable.")
        except ModelIncompatibleError:
            logger.error("Model artifact is incompatible; ML predictions unavailable.")
        yield

    app = FastAPI(
        title="PhishGuard-AI ML & Inspection Service",
        version="0.1.0",
        docs_url=None if resolved_settings.app_env == "production" else "/docs",
        redoc_url=None,
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings
    app.state.model_bundle = None

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "An internal ML service error occurred."},
        )

    app.include_router(health_router)
    app.include_router(predict_router)
    app.include_router(analyze_router)

    return app


def get_app() -> FastAPI:
    """Lazy ASGI entrypoint for `uvicorn app.main:get_app --factory`."""
    return create_app()
