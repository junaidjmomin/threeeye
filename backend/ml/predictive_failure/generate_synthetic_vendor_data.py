"""
Predictive Failure — Synthetic Vendor Dataset Generator.

Generates 500 synthetic vendor telemetry records with realistic
distributions matching Indian banking vendor risk profiles.

Fields generated:
  vendor_id, sla_score, cybersecurity_score, incident_count,
  financial_health, compliance_score, downtime_hours,
  regulatory_flags, patching_delay_days, audit_findings,
  risk_trend, vendor_tier, previous_incidents, final_risk_label

Run directly:
  python -m ml.predictive_failure.generate_synthetic_vendor_data
"""

import os
import random

import numpy as np
import pandas as pd

# Reproducible synthetic data for consistent demo results
RANDOM_SEED = 42
random.seed(RANDOM_SEED)
np.random.seed(RANDOM_SEED)

OUTPUT_CSV = os.path.join(os.path.dirname(__file__), "synthetic_vendor_dataset.csv")
NUM_VENDORS = 500


def _risk_label_from_profile(
    sla: float,
    cyber: float,
    incidents: int,
    financial: float,
    compliance: float,
    downtime: float,
    reg_flags: int,
    patch_delay: int,
    audit_findings: int,
    trend: float,
) -> str:
    """
    Deterministic risk labelling based on threshold rules.
    Mirrors the Third Eye scoring model to generate consistent training labels.
    """
    # Compute a simple composite score (0–100, higher = safer)
    composite = (
        sla * 0.18 +
        cyber * 0.22 +
        max(0.0, 100 - incidents * 3.0) * 0.12 +
        financial * 0.12 +
        compliance * 0.15 +
        max(0.0, 100 - downtime * 0.5) * 0.08 +
        max(0.0, 100 - reg_flags * 10.0) * 0.07 +
        max(0.0, 100 - patch_delay * 2.0) * 0.06
    )
    composite = float(np.clip(composite, 0, 100))

    # Apply trend modifier
    composite = composite * (1 + trend * 0.05)
    composite = float(np.clip(composite, 0, 100))

    # Exact same band thresholds as Third Eye scoring model
    if composite <= 24:
        return "CRITICAL"
    elif composite <= 49:
        return "HIGH"
    elif composite <= 74:
        return "WATCH"
    else:
        return "STABLE"


def generate_dataset(n: int = NUM_VENDORS) -> pd.DataFrame:
    """Generate n synthetic vendor records as a DataFrame."""
    rows = []

    # Explicitly create representative samples across all 4 risk bands
    # to guarantee the LightGBM classifier trains on all classes
    forced_profiles = [
        # CRITICAL vendors (score <= 24): very bad across all metrics
        {"sla": 20, "cyber": 15, "fin": 25, "comp": 18, "inc": 20, "down": 90, "reg": 7, "patch": 70, "audit": 10, "trend": -0.9, "tier": "material"},
        {"sla": 15, "cyber": 10, "fin": 20, "comp": 15, "inc": 22, "down": 100, "reg": 8, "patch": 85, "audit": 11, "trend": -0.95, "tier": "material"},
        {"sla": 25, "cyber": 18, "fin": 30, "comp": 22, "inc": 18, "down": 80, "reg": 6, "patch": 65, "audit": 9, "trend": -0.8, "tier": "material"},
        {"sla": 18, "cyber": 12, "fin": 22, "comp": 20, "inc": 21, "down": 95, "reg": 7, "patch": 78, "audit": 10, "trend": -0.85, "tier": "material"},
        # HIGH vendors (score 25-49): bad metrics
        {"sla": 38, "cyber": 30, "fin": 40, "comp": 35, "inc": 14, "down": 55, "reg": 4, "patch": 45, "audit": 6, "trend": -0.5, "tier": "significant"},
        {"sla": 42, "cyber": 28, "fin": 38, "comp": 32, "inc": 16, "down": 60, "reg": 5, "patch": 52, "audit": 7, "trend": -0.6, "tier": "significant"},
        {"sla": 35, "cyber": 32, "fin": 42, "comp": 38, "inc": 12, "down": 48, "reg": 3, "patch": 40, "audit": 5, "trend": -0.4, "tier": "significant"},
        {"sla": 45, "cyber": 35, "fin": 45, "comp": 40, "inc": 10, "down": 42, "reg": 4, "patch": 38, "audit": 5, "trend": -0.35, "tier": "material"},
    ]

    for i, p in enumerate(forced_profiles):
        tier_num = {"material": 3, "significant": 2, "standard": 1}[p["tier"]]
        label = _risk_label_from_profile(
            sla=p["sla"], cyber=p["cyber"], incidents=p["inc"],
            financial=p["fin"], compliance=p["comp"], downtime=p["down"],
            reg_flags=p["reg"], patch_delay=p["patch"], audit_findings=p["audit"], trend=p["trend"]
        )
        rows.append({
            "vendor_id": f"seed_{i:03d}",
            "sla_score": round(p["sla"], 2),
            "cybersecurity_score": round(p["cyber"], 2),
            "incident_count": int(p["inc"]),
            "financial_health": round(p["fin"], 2),
            "compliance_score": round(p["comp"], 2),
            "downtime_hours": round(p["down"], 2),
            "regulatory_flags": int(p["reg"]),
            "patching_delay_days": int(p["patch"]),
            "audit_findings": int(p["audit"]),
            "risk_trend": round(p["trend"], 3),
            "vendor_tier": p["tier"],
            "vendor_tier_num": tier_num,
            "previous_incidents": int(p["inc"]) + 2,
            "final_risk_label": label,
        })

    for i in range(n):
        # Vendor tier distribution: 20% material, 30% significant, 50% standard
        tier_val = random.choices(
            ["material", "significant", "standard"],
            weights=[20, 30, 50],
        )[0]
        tier_num = {"material": 3, "significant": 2, "standard": 1}[tier_val]

        # Score distributions differ by tier (material vendors are more scrutinised)
        tier_mult = 1.0 + (tier_num - 1) * 0.1

        # Core dimension scores (0-100, higher = better)
        sla_score = float(np.clip(np.random.normal(72, 18) * tier_mult, 0, 100))
        cyber_score = float(np.clip(np.random.normal(65, 22), 0, 100))
        financial_health = float(np.clip(np.random.normal(68, 20), 0, 100))
        compliance_score = float(np.clip(np.random.normal(70, 18), 0, 100))

        # Event-based features
        incident_count = int(np.clip(np.random.poisson(2.5), 0, 25))
        downtime_hours = float(np.clip(np.random.exponential(8), 0, 120))
        regulatory_flags = int(np.clip(np.random.poisson(0.8), 0, 8))
        patching_delay_days = int(np.clip(np.random.poisson(12), 0, 90))
        audit_findings = int(np.clip(np.random.poisson(1.5), 0, 12))
        previous_incidents = int(np.clip(np.random.poisson(3), 0, 20))

        # Risk trend: -1.0 (worsening fast) to +1.0 (improving fast)
        risk_trend = float(np.clip(np.random.normal(0, 0.4), -1.0, 1.0))

        # Compute final label
        label = _risk_label_from_profile(
            sla=sla_score,
            cyber=cyber_score,
            incidents=incident_count,
            financial=financial_health,
            compliance=compliance_score,
            downtime=downtime_hours,
            reg_flags=regulatory_flags,
            patch_delay=patching_delay_days,
            audit_findings=audit_findings,
            trend=risk_trend,
        )

        rows.append({
            "vendor_id": f"vendor_{i:04d}",
            "sla_score": round(sla_score, 2),
            "cybersecurity_score": round(cyber_score, 2),
            "incident_count": incident_count,
            "financial_health": round(financial_health, 2),
            "compliance_score": round(compliance_score, 2),
            "downtime_hours": round(downtime_hours, 2),
            "regulatory_flags": regulatory_flags,
            "patching_delay_days": patching_delay_days,
            "audit_findings": audit_findings,
            "risk_trend": round(risk_trend, 3),
            "vendor_tier": tier_val,
            "vendor_tier_num": tier_num,
            "previous_incidents": previous_incidents,
            "final_risk_label": label,
        })

    df = pd.DataFrame(rows)

    # Log class distribution for demo transparency
    print("Generated dataset class distribution:")
    print(df["final_risk_label"].value_counts())
    print(f"Total records: {len(df)}")

    return df


if __name__ == "__main__":
    df = generate_dataset(NUM_VENDORS)
    df.to_csv(OUTPUT_CSV, index=False)
    print(f"\nDataset saved to: {OUTPUT_CSV}")
