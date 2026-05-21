"""
Predictive Risk — FastAPI Router.

Exposes the 12-month vendor failure forecasting endpoints.
Uses the pre-trained LightGBM model via predictor.py.
Falls back to heuristic scoring if model pkl is not found.

Endpoints:
  POST /api/v1/predictive-risk/analyze        — predict for a given vendor payload
  GET  /api/v1/predictive-risk/top-vendors    — top 10 at-risk vendors (pre-scored)
  GET  /api/v1/predictive-risk/forecast/{id} — 12-month monthly risk projection
"""

import random
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.core.dependencies import get_current_user
from app.models.user import User

from ml.predictive_failure.explainability import generate_risk_factors, generate_risk_narrative
from ml.predictive_failure.feature_engineering import FEATURE_COLUMNS, engineer_single_vendor
from ml.predictive_failure.predictor import predict

router = APIRouter()


# ---------------------------------------------------------------------------
# Request / Response schemas (inline — clean for a hackathon POC)
# ---------------------------------------------------------------------------

class VendorAnalysisRequest(BaseModel):
    """Payload for /analyze endpoint. Mirrors the synthetic dataset fields."""
    vendor_name: str = "Unknown Vendor"
    sla_score: float = 70.0
    cybersecurity_score: float = 65.0
    incident_count: int = 2
    financial_health: float = 68.0
    compliance_score: float = 70.0
    downtime_hours: float = 8.0
    regulatory_flags: int = 1
    patching_delay_days: int = 10
    audit_findings: int = 1
    risk_trend: float = 0.0
    vendor_tier: str = "standard"
    previous_incidents: int = 3


class PredictionResponse(BaseModel):
    """Full prediction result with explainability."""
    vendor: str
    failure_probability: float
    projected_risk_band: str
    confidence_score: float
    top_risk_factors: list[str]
    risk_narrative: str
    risk_projection_window: str
    class_probabilities: dict | None = None
    model_used: str


class VendorForecastPoint(BaseModel):
    """A single month in the 12-month projection."""
    month: str
    failure_probability: float
    projected_risk_band: str


class ForecastResponse(BaseModel):
    """12-month risk trajectory for a specific vendor."""
    vendor_id: str
    vendor_name: str
    vendor: str                          # alias for vendor_name for frontend compatibility
    current_risk_band: str
    monthly_forecast: list[VendorForecastPoint]
    trend_direction: str    # IMPROVING | STABLE | DETERIORATING
    model_used: str = "lightgbm"         # model that produced the base prediction


# ---------------------------------------------------------------------------
# Mock vendor profiles — pre-computed for the /top-vendors endpoint
# These match real vendors in the Digital Twin graph for consistency
# ---------------------------------------------------------------------------

_MOCK_VENDORS = [
    {
        "vendor_id": "acme_payments",
        "vendor_name": "Acme Payments Ltd.",
        "sla_score": 42.0, "cybersecurity_score": 28.0, "incident_count": 14,
        "financial_health": 55.0, "compliance_score": 38.0, "downtime_hours": 48.0,
        "regulatory_flags": 4, "patching_delay_days": 42, "audit_findings": 7,
        "risk_trend": -0.6, "vendor_tier": "material", "vendor_tier_num": 3,
        "previous_incidents": 18,
    },
    {
        "vendor_id": "techserve_infra",
        "vendor_name": "TechServe Infrastructure",
        "sla_score": 35.0, "cybersecurity_score": 22.0, "incident_count": 18,
        "financial_health": 40.0, "compliance_score": 32.0, "downtime_hours": 72.0,
        "regulatory_flags": 5, "patching_delay_days": 58, "audit_findings": 9,
        "risk_trend": -0.8, "vendor_tier": "material", "vendor_tier_num": 3,
        "previous_incidents": 22,
    },
    {
        "vendor_id": "databridge",
        "vendor_name": "DataBridge Analytics",
        "sla_score": 58.0, "cybersecurity_score": 48.0, "incident_count": 8,
        "financial_health": 52.0, "compliance_score": 55.0, "downtime_hours": 28.0,
        "regulatory_flags": 3, "patching_delay_days": 28, "audit_findings": 4,
        "risk_trend": -0.3, "vendor_tier": "significant", "vendor_tier_num": 2,
        "previous_incidents": 10,
    },
    {
        "vendor_id": "cloudsec",
        "vendor_name": "CloudSec Systems",
        "sla_score": 62.0, "cybersecurity_score": 45.0, "incident_count": 7,
        "financial_health": 68.0, "compliance_score": 58.0, "downtime_hours": 22.0,
        "regulatory_flags": 2, "patching_delay_days": 22, "audit_findings": 3,
        "risk_trend": -0.2, "vendor_tier": "significant", "vendor_tier_num": 2,
        "previous_incidents": 8,
    },
    {
        "vendor_id": "fintech_kyc",
        "vendor_name": "FinTech KYC Bureau",
        "sla_score": 68.0, "cybersecurity_score": 62.0, "incident_count": 4,
        "financial_health": 72.0, "compliance_score": 65.0, "downtime_hours": 12.0,
        "regulatory_flags": 1, "patching_delay_days": 14, "audit_findings": 2,
        "risk_trend": -0.1, "vendor_tier": "significant", "vendor_tier_num": 2,
        "previous_incidents": 5,
    },
    {
        "vendor_id": "payswitch",
        "vendor_name": "PaySwitch India",
        "sla_score": 75.0, "cybersecurity_score": 70.0, "incident_count": 3,
        "financial_health": 78.0, "compliance_score": 72.0, "downtime_hours": 8.0,
        "regulatory_flags": 1, "patching_delay_days": 10, "audit_findings": 1,
        "risk_trend": 0.1, "vendor_tier": "significant", "vendor_tier_num": 2,
        "previous_incidents": 4,
    },
    {
        "vendor_id": "auditpro",
        "vendor_name": "AuditPro Services",
        "sla_score": 85.0, "cybersecurity_score": 80.0, "incident_count": 1,
        "financial_health": 88.0, "compliance_score": 88.0, "downtime_hours": 3.0,
        "regulatory_flags": 0, "patching_delay_days": 5, "audit_findings": 0,
        "risk_trend": 0.2, "vendor_tier": "standard", "vendor_tier_num": 1,
        "previous_incidents": 2,
    },
]

# Pre-compute predictions for all mock vendors at startup
# This ensures /top-vendors returns instantly during demo
_cached_top_vendors: list[dict] | None = None


def _get_top_vendors_cached() -> list[dict]:
    global _cached_top_vendors
    if _cached_top_vendors is not None:
        return _cached_top_vendors

    results = []
    for v in _MOCK_VENDORS:
        pred = predict(v)
        X_features = engineer_single_vendor(v)
        engineered_dict = dict(zip(FEATURE_COLUMNS, X_features.iloc[0].tolist()))
        risk_factors = generate_risk_factors(v, engineered_dict)

        results.append({
            "vendor_id": v["vendor_id"],
            "vendor": v["vendor_name"],
            "failure_probability": pred["failure_probability"],
            "projected_risk_band": pred["projected_risk_band"],
            "confidence_score": pred["confidence_score"],
            "class_probabilities": pred.get("class_probabilities"),   # added for frontend gauge display
            "top_risk_factors": risk_factors[:3],
            "risk_narrative": generate_risk_narrative(v["vendor_name"], pred["projected_risk_band"], risk_factors),
            "risk_projection_window": "12 months",
            "model_used": pred.get("model_used", "lightgbm"),
        })

    # Sort by failure_probability descending (highest risk first)
    results.sort(key=lambda x: -x["failure_probability"])
    _cached_top_vendors = results
    return results


def _build_monthly_forecast(vendor_id: str, base_prediction: dict, vendor_data: dict) -> list[dict]:
    """
    Build a 12-month monthly risk projection.
    Simulates month-by-month trajectory using the base prediction as anchor,
    with a slight trend drift (vendors don't recover or deteriorate overnight).
    """
    months = [
        "Jun", "Jul", "Aug", "Sep", "Oct", "Nov",
        "Dec", "Jan", "Feb", "Mar", "Apr", "May",
    ]
    current_year = datetime.now(timezone.utc).year

    base_prob = base_prediction["failure_probability"]
    trend = vendor_data.get("risk_trend", 0.0)

    forecast = []
    prob = base_prob

    for i, month in enumerate(months):
        # Simulate gradual drift based on trend, with random noise for realism
        drift = trend * 0.03 * (i + 1) + random.uniform(-0.02, 0.02)
        prob = float(max(0.01, min(0.98, prob + drift)))

        # Derive band from probability
        if prob >= 0.75:
            band = "CRITICAL"
        elif prob >= 0.50:
            band = "HIGH"
        elif prob >= 0.25:
            band = "WATCH"
        else:
            band = "STABLE"

        year = current_year if i < 7 else current_year + 1
        forecast.append({
            "month": f"{month} '{str(year)[2:]}",
            "failure_probability": round(prob, 3),
            "projected_risk_band": band,
        })

    return forecast


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post(
    "/analyze",
    response_model=PredictionResponse,
    summary="Predict failure probability for a vendor",
)
async def analyze_vendor(body: VendorAnalysisRequest, _user: User = Depends(get_current_user)):
    """
    Runs the LightGBM model against the provided vendor telemetry.

    Sample response:
    {
      "vendor": "Acme Payments Ltd.",
      "failure_probability": 0.78,
      "projected_risk_band": "HIGH",
      "confidence_score": 0.84,
      "top_risk_factors": [
        "Repeated SLA breaches (SLA score: 42/100)",
        "Cybersecurity incidents increasing",
        "Financial stress signals detected"
      ],
      "risk_projection_window": "12 months"
    }
    """
    vendor_dict = body.model_dump()
    vendor_name = vendor_dict.pop("vendor_name", "Unknown Vendor")

    pred = predict(vendor_dict)
    X_features = engineer_single_vendor(vendor_dict)
    engineered_dict = dict(zip(FEATURE_COLUMNS, X_features.iloc[0].tolist()))
    risk_factors = generate_risk_factors(vendor_dict, engineered_dict)
    narrative = generate_risk_narrative(vendor_name, pred["projected_risk_band"], risk_factors)

    return PredictionResponse(
        vendor=vendor_name,
        failure_probability=pred["failure_probability"],
        projected_risk_band=pred["projected_risk_band"],
        confidence_score=pred["confidence_score"],
        top_risk_factors=risk_factors[:5],
        risk_narrative=narrative,
        risk_projection_window="12 months",
        class_probabilities=pred.get("class_probabilities"),
        model_used=pred.get("model_used", "lightgbm"),
    )


@router.get(
    "/top-vendors",
    summary="Top 10 vendors by predicted failure probability",
)
async def get_top_risk_vendors(_user: User = Depends(get_current_user)):
    """
    Returns pre-scored top-risk vendors sorted by failure probability.
    Results are cached at startup for instant demo response.

    Sample response:
    [
      {
        "vendor_id": "acme_payments",
        "vendor": "Acme Payments Ltd.",
        "failure_probability": 0.78,
        "projected_risk_band": "HIGH",
        "confidence_score": 0.84,
        "top_risk_factors": ["Repeated SLA breaches", "..."],
        "risk_projection_window": "12 months"
      }
    ]
    """
    return _get_top_vendors_cached()


@router.get(
    "/forecast/{vendor_id}",
    response_model=ForecastResponse,
    summary="12-month monthly risk forecast for a specific vendor",
)
async def get_vendor_forecast(vendor_id: str, _user: User = Depends(get_current_user)):
    """
    Returns a month-by-month risk trajectory for the next 12 months.
    Useful for the line chart in the Risk Forecast dashboard.

    Sample response:
    {
      "vendor_id": "acme_payments",
      "vendor_name": "Acme Payments Ltd.",
      "current_risk_band": "HIGH",
      "monthly_forecast": [
        {"month": "Jun '25", "failure_probability": 0.75, "projected_risk_band": "HIGH"},
        ...
      ],
      "trend_direction": "DETERIORATING"
    }
    """
    # Find vendor in mock dataset
    vendor_data = next((v for v in _MOCK_VENDORS if v["vendor_id"] == vendor_id), None)
    if vendor_data is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Vendor '{vendor_id}' not found in predictive risk dataset",
        )

    pred = predict(vendor_data)
    monthly = _build_monthly_forecast(vendor_id, pred, vendor_data)

    # Determine overall trend direction from first → last month
    first_prob = monthly[0]["failure_probability"]
    last_prob = monthly[-1]["failure_probability"]
    delta = last_prob - first_prob
    if delta > 0.05:
        trend = "DETERIORATING"
    elif delta < -0.05:
        trend = "IMPROVING"
    else:
        trend = "STABLE"

    return ForecastResponse(
        vendor_id=vendor_id,
        vendor_name=vendor_data["vendor_name"],
        vendor=vendor_data["vendor_name"],       # alias for frontend
        current_risk_band=pred["projected_risk_band"],
        monthly_forecast=[VendorForecastPoint(**m) for m in monthly],
        trend_direction=trend,
        model_used=pred.get("model_used", "lightgbm"),
    )
