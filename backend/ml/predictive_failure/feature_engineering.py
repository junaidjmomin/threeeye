"""
Predictive Failure — Feature Engineering.

Transforms raw vendor telemetry into a feature matrix suitable
for the LightGBM classifier. All features are numeric (0-1 range
or small integers) to ensure stable model performance.

Features produced:
  - sla_score_norm         : SLA score / 100
  - cyber_score_norm       : Cybersecurity score / 100
  - financial_norm         : Financial health / 100
  - compliance_norm        : Compliance score / 100
  - incident_rate          : incident_count / 25 (max)
  - downtime_norm          : downtime_hours / 120 (max)
  - reg_flag_rate          : regulatory_flags / 8 (max)
  - patch_delay_norm       : patching_delay_days / 90 (max)
  - audit_severity         : audit_findings / 12 (max)
  - trend_signal           : risk_trend (already -1 to +1)
  - tier_weight            : vendor_tier_num / 3
  - historical_incident_rate: previous_incidents / 20
  - composite_risk_signal  : derived composite pressure score
"""

import numpy as np
import pandas as pd


# Feature column names in stable order (must match training order exactly)
FEATURE_COLUMNS = [
    "sla_score_norm",
    "cyber_score_norm",
    "financial_norm",
    "compliance_norm",
    "incident_rate",
    "downtime_norm",
    "reg_flag_rate",
    "patch_delay_norm",
    "audit_severity",
    "trend_signal",
    "tier_weight",
    "historical_incident_rate",
    "composite_risk_signal",
]

# Map string labels to integers for LightGBM
LABEL_MAP = {"STABLE": 0, "WATCH": 1, "HIGH": 2, "CRITICAL": 3}
LABEL_REVERSE = {v: k for k, v in LABEL_MAP.items()}


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Transform raw telemetry DataFrame into normalised feature matrix.

    Args:
        df: Raw DataFrame with vendor telemetry columns

    Returns:
        Feature DataFrame with FEATURE_COLUMNS columns
    """
    features = pd.DataFrame()

    features["sla_score_norm"] = df["sla_score"] / 100.0
    features["cyber_score_norm"] = df["cybersecurity_score"] / 100.0
    features["financial_norm"] = df["financial_health"] / 100.0
    features["compliance_norm"] = df["compliance_score"] / 100.0

    features["incident_rate"] = (df["incident_count"] / 25.0).clip(0, 1)
    features["downtime_norm"] = (df["downtime_hours"] / 120.0).clip(0, 1)
    features["reg_flag_rate"] = (df["regulatory_flags"] / 8.0).clip(0, 1)
    features["patch_delay_norm"] = (df["patching_delay_days"] / 90.0).clip(0, 1)
    features["audit_severity"] = (df["audit_findings"] / 12.0).clip(0, 1)

    features["trend_signal"] = df["risk_trend"]  # already -1 to +1

    # Tier weight: standard=0.33, significant=0.67, material=1.0
    tier_col = df.get("vendor_tier_num", df.get("vendor_tier", 1))
    if tier_col.dtype == object:
        tier_map = {"standard": 1, "significant": 2, "material": 3}
        tier_col = tier_col.map(tier_map).fillna(1)
    features["tier_weight"] = (tier_col / 3.0).clip(0, 1)

    features["historical_incident_rate"] = (df["previous_incidents"] / 20.0).clip(0, 1)

    # Composite risk signal: combines the main pressure indicators
    # High score = vendor under more pressure (inverse of safety)
    features["composite_risk_signal"] = (
        (1 - features["sla_score_norm"]) * 0.20 +
        (1 - features["cyber_score_norm"]) * 0.22 +
        (1 - features["compliance_norm"]) * 0.15 +
        features["incident_rate"] * 0.15 +
        features["reg_flag_rate"] * 0.10 +
        features["patch_delay_norm"] * 0.08 +
        features["audit_severity"] * 0.10
    ).clip(0, 1)

    return features[FEATURE_COLUMNS]


def prepare_training_data(df: pd.DataFrame):
    """
    Prepare (X, y) training matrices from the raw dataset.

    Returns:
        X (pd.DataFrame), y (pd.Series of int)
    """
    X = engineer_features(df)
    y = df["final_risk_label"].map(LABEL_MAP)
    return X, y


def engineer_single_vendor(vendor_dict: dict) -> pd.DataFrame:
    """
    Engineer features for a single vendor dict (from API payload).

    Args:
        vendor_dict: Dict matching the raw telemetry field names

    Returns:
        Single-row feature DataFrame with FEATURE_COLUMNS
    """
    df = pd.DataFrame([vendor_dict])
    # Fill any missing optional fields with safe defaults
    defaults = {
        "sla_score": 70.0, "cybersecurity_score": 65.0, "financial_health": 68.0,
        "compliance_score": 70.0, "incident_count": 2, "downtime_hours": 8.0,
        "regulatory_flags": 1, "patching_delay_days": 10, "audit_findings": 1,
        "risk_trend": 0.0, "vendor_tier": "standard", "vendor_tier_num": 1,
        "previous_incidents": 3,
    }
    for col, default in defaults.items():
        if col not in df.columns:
            df[col] = default

    return engineer_features(df)
