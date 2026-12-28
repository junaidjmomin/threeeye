import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Ensure the backend root (parent of `app/`) is on sys.path so that
# `services/` package imports work alongside `app/` imports. This must precede
# route imports, which transitively import `services/`.
if str(Path(__file__).resolve().parent.parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.api.v1.router import api_router
from app.api.v1.websocket import router as ws_router
from app.core.config import settings

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # ── Startup ──────────────────────────────────────────────────────────────
    logger.info("Third Eye starting up — seeding demo incidents...")
    try:
        from app.core.database import AsyncSessionLocal
        from services.simulation.signal_simulator import preload_demo_incidents
        async with AsyncSessionLocal() as db:
            result = await preload_demo_incidents(db)
        logger.info(
            "Demo preload complete: injected=%s skipped=%s errors=%s",
            result.get("injected", []),
            result.get("skipped", []),
            result.get("errors", []),
        )
    except Exception as exc:
        logger.warning("Demo preload skipped: %s", exc)
    yield
    # ── Shutdown ─────────────────────────────────────────────────────────────


app = FastAPI(
    title="Third Eye API",
    description="AI-Powered Vendor Risk Intelligence Platform",
    version="0.2.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API routes
app.include_router(api_router)
app.include_router(ws_router)


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "thirdeye-backend",
        "version": "0.2.0",
        "features": ["digital-twin", "predictive-risk", "signals", "audit", "recommendations", "simulation"],
    }
