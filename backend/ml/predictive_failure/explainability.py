"""
Predictive Failure — Explainability Engine.

Generates human-readable risk factor explanations from LightGBM
feature importances and vendor telemetry values.

This is a simplified SHAP-style approach:
  - Identify which features deviate most from a "safe" baseline
  - Translate feature deviations into plain-language risk statements
  - Return top 3-5 contributing factors

Example output:
  "Vendor projected HIGH risk due to:
   - Repeated SLA breaches (SLA score: 42/100)
   - Rising cybersecurity incidents (12 incidents detected)
   - Deteriorating compliance posture (score: 38/100)"
"""

import os
import pickle

_MODEL_PATH = os.path.join(os.path.dirname(__file__), "vendor_failure_model.pkl")

# Feature → human-readable risk statement template
# Each template has a direction: "low_is_bad" or "high_is_bad"
_FEATURE_TEMPLATES = {
    "sla_score_norm": {
        "direction": "low_is_bad",
        "threshold": 0.60,        # below 60% → risk flag
        "template": "Repeated SLA breaches (SLA score: {raw:.0f}/100)",
        "raw_field": "sla_score",
    },
    "cyber_score_norm": {
        "direction": "low_is_bad",
        "threshold": 0.55,
        "template": "Deteriorating cybersecurity posture (score: {raw:.0f}/100)",
        "raw_field": "cybersecurity_score",
    },
    "compliance_norm": {
        "direction": "low_is_bad",
        "threshold": 0.60,
        "template": "Compliance gaps identified (compliance score: {raw:.0f}/100)",
        "raw_field": "compliance_score",
    },
    "incident_rate": {
        "direction": "high_is_bad",
        "threshold": 0.20,
        "template": "Rising cybersecurity incidents ({raw:.0f} incidents logged)",
        "raw_field": "incident_count",
    },
    "reg_flag_rate": {
        "direction": "high_is_bad",
        "threshold": 0.20,
        "template": "Active regulatory flags ({raw:.0f} flags — RBI / CERT-In exposure)",
        "raw_field": "regulatory_flags",
    },
    "patch_delay_norm": {
        "direction": "high_is_bad",
        "threshold": 0.20,
        "template": "Delayed security patching ({raw:.0f} days average lag)",
        "raw_field": "patching_delay_days",
    },
    "audit_severity": {
        "direction": "high_is_bad",
        "threshold": 0.20,
        "template": "Unresolved audit findings ({raw:.0f} open items)",
        "raw_field": "audit_findings",
    },
    "downtime_norm": {
        "direction": "high_is_bad",
        "threshold": 0.15,
        "template": "Elevated downtime hours ({raw:.1f} hours in review period)",
        "raw_field": "downtime_hours",
    },
    "financial_norm": {
        "direction": "low_is_bad",
        "threshold": 0.55,
        "template": "Financial stress signals detected (health score: {raw:.0f}/100)",
        "raw_field": "financial_health",
    },
    "trend_signal": {
        "direction": "low_is_bad",
        "threshold": -0.1,
        "template": "Worsening risk trend (trajectory: {raw:+.2f}, declining posture)",
        "raw_field": "risk_trend",
    },
    "historical_incident_rate": {
        "direction": "high_is_bad",
        "threshold": 0.20,
        "template": "History of repeated incidents ({raw:.0f} incidents over vendor lifetime)",
        "raw_field": "previous_incidents",
    },
}


def _load_model():
    """Load the model for feature importance extraction."""
    if os.path.exists(_MODEL_PATH):
        with open(_MODEL_PATH, "rb") as f:
            return pickle.load(f)
    return None


def generate_risk_factors(vendor_data: dict, engineered_features: dict) -> list[str]:
    """
    Generate human-readable risk factor explanations.

    Strategy:
    1. Load LightGBM feature importances (if model available)
    2. Multiply importance by deviation from safe baseline
    3. Return top 3-5 factors as plain English strings

    Args:
        vendor_data: Raw vendor telemetry (original field names)
        engineered_features: Normalised feature values (feature names from FEATURE_COLUMNS)

    Returns:
        List of human-readable risk factor strings (3-5 items)
    """
    risk_factors = []

    model = _load_model()

    # Get feature importances (or uniform if no model)
    if model is not None:
        from ml.predictive_failure.feature_engineering import FEATURE_COLUMNS
        importances = dict(zip(FEATURE_COLUMNS, model.feature_importances_))
        total_importance = sum(importances.values()) or 1.0
        # Normalise importances to 0-1
        importances = {k: v / total_importance for k, v in importances.items()}
    else:
        # Uniform weights as fallback
        importances = {k: 1.0 for k in _FEATURE_TEMPLATES}

    # Score each feature for risk contribution
    scored_factors = []
    for feat_name, config in _FEATURE_TEMPLATES.items():
        feat_val = engineered_features.get(feat_name, 0.5)
        importance = importances.get(feat_name, 0.1)

        # Compute deviation from safe zone
        if config["direction"] == "low_is_bad":
            # Risk when value is BELOW threshold
            deviation = max(0, config["threshold"] - feat_val)
        else:
            # Risk when value is ABOVE threshold
            deviation = max(0, feat_val - config["threshold"])

        # Risk score = importance × deviation
        risk_score = importance * deviation

        if risk_score > 0.005:  # Only include meaningful contributors
            raw_val = vendor_data.get(config["raw_field"], feat_val)
            statement = config["template"].format(raw=raw_val)
            scored_factors.append((risk_score, statement))

    # Sort by risk contribution descending, return top 5
    scored_factors.sort(key=lambda x: -x[0])
    risk_factors = [stmt for _, stmt in scored_factors[:5]]

    # Always return at least 2 factors for demo robustness
    if not risk_factors:
        risk_factors = [
            "Vendor risk posture requires ongoing monitoring",
            "Baseline risk level within acceptable parameters",
        ]

    return risk_factors


def generate_risk_narrative(vendor_name: str, risk_band: str, risk_factors: list[str]) -> str:
    """
    Generate a plain-English summary paragraph.

    Example:
      "Acme Payments is projected HIGH risk over the next 12 months due to:
       repeated SLA breaches, rising cybersecurity incidents, and deteriorating
       compliance posture. Immediate CISO review recommended."
    """
    if not risk_factors:
        return f"{vendor_name} is projected {risk_band} risk. No critical anomalies detected."

    factors_text = "; ".join(f.split("(")[0].strip().lower() for f in risk_factors[:3])

    actions = {
        "CRITICAL": "Immediate Board-level escalation and CERT-In readiness review required.",
        "HIGH": "Escalate to CISO and CRO. Initiate vendor review within 48 hours.",
        "WATCH": "Notify vendor risk team. Schedule audit within 30 days.",
        "STABLE": "Continue routine monitoring schedule.",
    }
    action = actions.get(risk_band, "Monitor closely.")

    return (
        f"{vendor_name} is projected {risk_band} risk over the next 12 months "
        f"due to: {factors_text}. {action}"
    )
