from fastapi import APIRouter

from app.api.v1 import (
    alerts,
    audit,
    auth,
    compliance,
    consortium,
    dashboard,
    digital_twin,
    ingest,
    predictive_risk,
    recommendations,
    reports,
    risk_trends,
    signals,
    simulation,
    vendors,
    workflows,
)

api_router = APIRouter(prefix="/api/v1")

# Core API
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["dashboard"])
api_router.include_router(vendors.router, prefix="/vendors", tags=["vendors"])
api_router.include_router(alerts.router, prefix="/alerts", tags=["alerts"])
api_router.include_router(workflows.router, prefix="/workflows", tags=["workflows"])
api_router.include_router(compliance.router, prefix="/compliance", tags=["compliance"])
api_router.include_router(reports.router, prefix="/reports", tags=["reports"])
api_router.include_router(consortium.router, prefix="/consortium", tags=["consortium"])
api_router.include_router(risk_trends.router, prefix="/risk-trends", tags=["risk-trends"])
api_router.include_router(ingest.router, prefix="/ingest", tags=["ingest"])

# Phase 2 — Advanced AI Features
api_router.include_router(digital_twin.router, prefix="/digital-twin", tags=["digital-twin"])
api_router.include_router(predictive_risk.router, prefix="/predictive-risk", tags=["predictive-risk"])

# Phase 3 — Orchestration Visibility (signals, audit, recommendations, simulation)
api_router.include_router(signals.router, prefix="/signals", tags=["signals"])
api_router.include_router(audit.router, prefix="/audit", tags=["audit"])
api_router.include_router(recommendations.router, prefix="/recommendations", tags=["recommendations"])
api_router.include_router(simulation.router, prefix="/simulation", tags=["simulation"])
