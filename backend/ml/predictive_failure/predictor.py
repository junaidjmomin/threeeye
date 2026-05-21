"""
Predictive Failure — Model Predictor.

Loads the pre-trained LightGBM model (vendor_failure_model.pkl)
and exposes a clean prediction interface.

If the pkl file doesn't exist (first run without training),
falls back to a heuristic scorer so the API still works.

The predictor is a lazy singleton — the model is loaded once
on first call and cached for the lifetime of the process.
"""

import os
import pickle
from typing import Optional

import numpy as np

from ml.predictive_failure.feature_engineering import (
    LABEL_REVERSE,
    engineer_single_vendor,
)

MODEL_PATH = os.path.join(os.path.dirname(__file__), "vendor_failure_model.pkl")

# Lazy singleton — loaded on first use
_model = None


def _load_model():
    """Load the LightGBM model from disk. Called once at first predict()."""
    global _model
    if _model is None and os.path.exists(MODEL_PATH):
        with open(MODEL_PATH, "rb") as f:
            _model = pickle.load(f)
    return _model


def _heuristic_predict(features_dict: dict) -> dict:
    """
    Fallback heuristic when no model pkl is available.
    Simple weighted rule to produce a plausible demo response.
    """
    sla = features_dict.get("sla_score", 70) / 100
    cyber = features_dict.get("cybersecurity_score", 65) / 100
    compliance = features_dict.get("compliance_score", 70) / 100
    incidents = min(features_dict.get("incident_count", 2) / 25, 1.0)

    # Composite pressure score (higher = riskier)
    pressure = (1 - sla) * 0.25 + (1 - cyber) * 0.30 + (1 - compliance) * 0.20 + incidents * 0.25
    failure_probability = float(np.clip(pressure, 0, 1))

    if pressure >= 0.75:
        band = "CRITICAL"
    elif pressure >= 0.50:
        band = "HIGH"
    elif pressure >= 0.25:
        band = "WATCH"
    else:
        band = "STABLE"

    return {
        "failure_probability": round(failure_probability, 3),
        "projected_risk_band": band,
        "confidence_score": 0.72,  # fixed confidence for heuristic
        "model_used": "heuristic_fallback",
    }


def predict(vendor_data: dict) -> dict:
    """
    Predict vendor failure probability over the next 12 months.

    Args:
        vendor_data: Dict with vendor telemetry fields (see feature_engineering.py)

    Returns:
        Dict with:
          - failure_probability: float 0-1
          - projected_risk_band: str (STABLE | WATCH | HIGH | CRITICAL)
          - confidence_score: float 0-1
          - model_used: str (lightgbm | heuristic_fallback)
    """
    model = _load_model()

    if model is None:
        # No pre-trained model — use heuristic fallback
        return _heuristic_predict(vendor_data)

    try:
        # Engineer features into the model's expected format
        X = engineer_single_vendor(vendor_data)

        # Get class probabilities [STABLE, WATCH, HIGH, CRITICAL]
        proba = model.predict_proba(X)[0]
        predicted_class = int(np.argmax(proba))
        predicted_band = LABEL_REVERSE[predicted_class]

        # failure_probability = probability of HIGH or CRITICAL (classes 2 and 3)
        failure_prob = float(proba[2] + proba[3])
        confidence = float(proba[predicted_class])

        return {
            "failure_probability": round(failure_prob, 3),
            "projected_risk_band": predicted_band,
            "confidence_score": round(confidence, 3),
            "class_probabilities": {
                "STABLE": round(float(proba[0]), 3),
                "WATCH": round(float(proba[1]), 3),
                "HIGH": round(float(proba[2]), 3),
                "CRITICAL": round(float(proba[3]), 3),
            },
            "model_used": "lightgbm",
        }
    except Exception:
        # Any feature engineering error → fall back gracefully
        return _heuristic_predict(vendor_data)
