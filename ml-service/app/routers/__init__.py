"""FastAPI routers package."""

from app.routers.analyze import router as analyze_router
from app.routers.health import router as health_router
from app.routers.predict import router as predict_router

__all__ = ["analyze_router", "health_router", "predict_router"]
