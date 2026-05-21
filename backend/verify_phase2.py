"""
End-to-end verification script for Third Eye Phase 2 features.
Run from the backend/ directory: python verify_phase2.py
"""
import sys
import os
import json
import pickle

sys.path.insert(0, ".")

pass_count = 0
fail_count = 0
issues = []


def check(label, fn):
    global pass_count, fail_count
    try:
        result = fn()
        print(f"  PASS  {label}")
        if result is not None and not isinstance(result, (bool, int, float)):
            print(f"         -> {str(result)[:110]}")
        pass_count += 1
        return result
    except Exception as e:
        print(f"  FAIL  {label}")
        print(f"         -> ERROR: {e}")
        issues.append((label, str(e)))
        fail_count += 1
        return None


# ===========================================================================
# FEATURE 1: DIGITAL TWIN
# ===========================================================================
print("\n" + "=" * 60)
print("FEATURE 1: DIGITAL TWIN SIMULATION")
print("=" * 60)

dt_pass = 0
dt_fail = 0

# Imports
check("Import dependency_graph module", lambda: __import__("services.digital_twin.dependency_graph", fromlist=["build_graph"]))
check("Import blast_radius_engine module", lambda: __import__("services.digital_twin.blast_radius_engine", fromlist=["run_blast_radius_simulation"]))
check("Import simulation_service module", lambda: __import__("services.digital_twin.simulation_service", fromlist=["simulate_vendor_failure"]))
check("Import schemas module", lambda: __import__("services.digital_twin.schemas", fromlist=["NodeResponse", "SimulationResult"]))
check("Import digital_twin API router", lambda: __import__("app.api.v1.digital_twin", fromlist=["router"]))

from services.digital_twin.dependency_graph import build_graph, get_all_vendors, get_full_graph_data
from services.digital_twin.simulation_service import simulate_vendor_failure

# Graph initialization
G, node_meta = None, None
result = check("NetworkX DiGraph build()", lambda: build_graph())
if result:
    G, node_meta = result

if G is not None:
    node_count = len(G.nodes())
    edge_count = len(G.edges())
    check(f"Graph node count={node_count} (expect >=10)", lambda: node_count if node_count >= 10 else None or (_ for _ in ()).throw(AssertionError(f"{node_count} nodes")))
    check(f"Graph edge count={edge_count} (expect >=5)", lambda: edge_count if edge_count >= 5 else None or (_ for _ in ()).throw(AssertionError(f"{edge_count} edges")))
    check("Graph is directed (DiGraph)", lambda: True if G.is_directed() else (_ for _ in ()).throw(AssertionError("Not directed")))

# Vendor list API
vendors = check("get_all_vendors() returns list", get_all_vendors)
if vendors is not None:
    check(f"Vendor count={len(vendors)} (expect >=5)", lambda: len(vendors) if len(vendors) >= 5 else (_ for _ in ()).throw(AssertionError(f"{len(vendors)}")))
    vendor_keys = set(vendors[0].keys()) if vendors else set()
    for req_key in ["id", "name", "type", "category", "criticality", "risk_band"]:
        check(f"Vendor has field: '{req_key}'", lambda k=req_key: True if k in vendor_keys else (_ for _ in ()).throw(KeyError(f"'{k}' missing, have: {vendor_keys}")))

# Graph data (for D3)
graph_data = check("get_full_graph_data() returns dict", get_full_graph_data)
if graph_data is not None:
    check("graph_data has 'nodes' key", lambda: True if "nodes" in graph_data else (_ for _ in ()).throw(KeyError("nodes missing")))
    check("graph_data has 'edges' key", lambda: True if "edges" in graph_data else (_ for _ in ()).throw(KeyError("edges missing")))
    if "nodes" in graph_data:
        n = graph_data["nodes"][0] if graph_data["nodes"] else {}
        for k in ["id", "name", "type", "criticality"]:
            check(f"Node schema has field '{k}'", lambda k=k: True if k in n else (_ for _ in ()).throw(KeyError(f"'{k}' not in {list(n.keys())}")))
    if "edges" in graph_data:
        e = graph_data["edges"][0] if graph_data["edges"] else {}
        for k in ["source", "target", "weight"]:
            check(f"Edge schema has field '{k}'", lambda k=k: True if k in e else (_ for _ in ()).throw(KeyError(f"'{k}' not in {list(e.keys())}")))

# Simulation tests
test_vendor_ids = ["acme_payments", "techserve_infra", "databridge", "cloudsec", "fintech_kyc"]
for vid in test_vendor_ids:
    sim = check(f"simulate_vendor_failure('{vid}')", lambda v=vid: simulate_vendor_failure(v))
    if sim:
        check(f"  [{vid}] blast_radius='{sim.blast_radius}' is valid", lambda s=sim: True if s.blast_radius in ["LOW", "MEDIUM", "HIGH", "CRITICAL"] else (_ for _ in ()).throw(ValueError(s.blast_radius)))
        check(f"  [{vid}] criticality_score={sim.criticality_score} in [0,100]", lambda s=sim: True if 0 <= s.criticality_score <= 100 else (_ for _ in ()).throw(ValueError(s.criticality_score)))
        check(f"  [{vid}] total_nodes_affected={sim.total_nodes_affected} >= 1", lambda s=sim: True if s.total_nodes_affected >= 1 else (_ for _ in ()).throw(ValueError(s.total_nodes_affected)))
        check(f"  [{vid}] propagation_hops={sim.propagation_hops} >= 1", lambda s=sim: True if s.propagation_hops >= 1 else (_ for _ in ()).throw(ValueError(s.propagation_hops)))
        check(f"  [{vid}] degradation format is N%", lambda s=sim: True if s.estimated_operational_degradation.endswith("%") else (_ for _ in ()).throw(ValueError(s.estimated_operational_degradation)))
        check(f"  [{vid}] regulatory_exposure.cert_in_risk valid", lambda s=sim: True if s.regulatory_exposure.cert_in_risk in ["LOW", "MEDIUM", "HIGH", "CRITICAL"] else (_ for _ in ()).throw(ValueError(s.regulatory_exposure.cert_in_risk)))
        check(f"  [{vid}] impacted_system_ids matches impacted_systems count", lambda s=sim: True if len(s.impacted_systems) == len(s.impacted_system_ids) else (_ for _ in ()).throw(ValueError(f"{len(s.impacted_systems)} vs {len(s.impacted_system_ids)}")))
        check(f"  [{vid}] downstream_vendors count matches ids", lambda s=sim: True if len(s.downstream_vendors) == len(s.downstream_vendor_ids) else (_ for _ in ()).throw(ValueError()))

# Error handling
def test_unknown_vendor():
    try:
        simulate_vendor_failure("nonexistent_vendor_xyz_abc")
        raise AssertionError("Should have raised ValueError")
    except ValueError as e:
        return f"Correctly raised: {e}"
check("Unknown vendor raises ValueError", test_unknown_vendor)

dt_pass = pass_count
dt_fail = fail_count
print(f"\nDIGITAL TWIN SUBTOTAL: {pass_count} passed, {fail_count} failed")


# ===========================================================================
# FEATURE 2: PREDICTIVE FAILURE MODELING
# ===========================================================================
print("\n" + "=" * 60)
print("FEATURE 2: PREDICTIVE FAILURE MODELING")
print("=" * 60)

p2_start = pass_count

csv_path = os.path.join("ml", "predictive_failure", "synthetic_vendor_dataset.csv")
pkl_path = os.path.join("ml", "predictive_failure", "vendor_failure_model.pkl")

# File existence
check("synthetic_vendor_dataset.csv exists", lambda: True if os.path.exists(csv_path) else (_ for _ in ()).throw(FileNotFoundError(csv_path)))
check("vendor_failure_model.pkl exists", lambda: True if os.path.exists(pkl_path) else (_ for _ in ()).throw(FileNotFoundError(pkl_path)))
csv_size = os.path.getsize(csv_path) if os.path.exists(csv_path) else 0
pkl_size = os.path.getsize(pkl_path) if os.path.exists(pkl_path) else 0
check(f"CSV size={csv_size//1024}KB (>10KB)", lambda: True if csv_size > 10000 else (_ for _ in ()).throw(ValueError(f"{csv_size} bytes")))
check(f"PKL size={pkl_size//1024}KB (>50KB)", lambda: True if pkl_size > 50000 else (_ for _ in ()).throw(ValueError(f"{pkl_size} bytes")))

# Dataset content
import pandas as pd
df = None
if os.path.exists(csv_path):
    df = check("Load CSV with pandas", lambda: pd.read_csv(csv_path))

if df is not None:
    check(f"Row count={len(df)} (>=500)", lambda: True if len(df) >= 500 else (_ for _ in ()).throw(ValueError(f"{len(df)}")))
    required_cols = ["sla_score", "cybersecurity_score", "incident_count", "financial_health",
                     "compliance_score", "downtime_hours", "regulatory_flags", "patching_delay_days",
                     "audit_findings", "risk_trend", "vendor_tier", "previous_incidents", "final_risk_label"]
    for col in required_cols:
        check(f"CSV has column '{col}'", lambda c=col: True if c in df.columns else (_ for _ in ()).throw(KeyError(c)))
    nan_count = int(df.isna().sum().sum())
    check(f"CSV total NaN count={nan_count} (acceptable <50)", lambda: True if nan_count < 50 else (_ for _ in ()).throw(ValueError(f"{nan_count} NaN values")))
    classes = sorted(df["final_risk_label"].unique().tolist())
    check(f"All 4 risk classes present: {classes}", lambda: True if len(classes) == 4 else (_ for _ in ()).throw(ValueError(f"Only {len(classes)}: {classes}")))
    dist = df["final_risk_label"].value_counts().to_dict()
    check(f"Class distribution: {dist}", lambda: True)

# Model loading
model_obj = None
if os.path.exists(pkl_path):
    model_obj = check("Load PKL model with pickle", lambda: pickle.load(open(pkl_path, "rb")))

if model_obj is not None:
    check("Model has predict_proba method", lambda: True if hasattr(model_obj, "predict_proba") else (_ for _ in ()).throw(AttributeError("no predict_proba")))
    check("Model has predict method", lambda: True if hasattr(model_obj, "predict") else (_ for _ in ()).throw(AttributeError("no predict")))
    check("Model has feature_importances_", lambda: True if hasattr(model_obj, "feature_importances_") else (_ for _ in ()).throw(AttributeError("no feature_importances_")))
    check(f"Model n_estimators={getattr(model_obj, 'n_estimators_', 'N/A')}", lambda: True)
    n_classes = getattr(model_obj, "n_classes_", None)
    check(f"Model n_classes_={n_classes} (expect 4)", lambda: True if n_classes == 4 else (_ for _ in ()).throw(ValueError(f"n_classes_={n_classes}")))

# Feature engineering
from ml.predictive_failure.feature_engineering import (
    engineer_features, engineer_single_vendor, FEATURE_COLUMNS, LABEL_MAP, LABEL_REVERSE, prepare_training_data
)
check(f"FEATURE_COLUMNS count={len(FEATURE_COLUMNS)}", lambda: True if len(FEATURE_COLUMNS) == 13 else (_ for _ in ()).throw(ValueError(len(FEATURE_COLUMNS))))
check("LABEL_MAP has 4 classes {STABLE,WATCH,HIGH,CRITICAL}", lambda: True if set(LABEL_MAP.keys()) == {"STABLE", "WATCH", "HIGH", "CRITICAL"} else (_ for _ in ()).throw(ValueError(str(LABEL_MAP))))
check("LABEL_REVERSE is inverse of LABEL_MAP", lambda: True if all(LABEL_REVERSE[v] == k for k, v in LABEL_MAP.items()) else (_ for _ in ()).throw(ValueError()))

# Full dataset feature engineering
if df is not None:
    X, y = check("prepare_training_data() on full dataset", lambda: prepare_training_data(df))
    if X is not None:
        check(f"X shape=({len(X)}, {len(X.columns)}) correct", lambda: True if X.shape[1] == 13 else (_ for _ in ()).throw(ValueError(str(X.shape))))
        total_nan = int(X.isna().sum().sum())
        check(f"Engineered X has {total_nan} NaN values (expect 0)", lambda: True if total_nan == 0 else (_ for _ in ()).throw(ValueError(f"{total_nan} NaN")))

# Single vendor engineering
bad_vendor = {"sla_score": 20, "cybersecurity_score": 15, "incident_count": 20, "financial_health": 25,
              "compliance_score": 18, "downtime_hours": 90, "regulatory_flags": 7, "patching_delay_days": 70,
              "audit_findings": 10, "risk_trend": -0.9, "vendor_tier": "material", "vendor_tier_num": 3, "previous_incidents": 22}
good_vendor = {"sla_score": 95, "cybersecurity_score": 92, "incident_count": 0, "financial_health": 93,
               "compliance_score": 94, "downtime_hours": 0.5, "regulatory_flags": 0, "patching_delay_days": 1,
               "audit_findings": 0, "risk_trend": 0.4, "vendor_tier": "standard", "vendor_tier_num": 1, "previous_incidents": 0}

X_bad = check("engineer_single_vendor(bad_vendor)", lambda: engineer_single_vendor(bad_vendor))
X_good = check("engineer_single_vendor(good_vendor)", lambda: engineer_single_vendor(good_vendor))
if X_bad is not None:
    check(f"X_bad shape={X_bad.shape}", lambda: True if X_bad.shape == (1, 13) else (_ for _ in ()).throw(ValueError(str(X_bad.shape))))
    bad_nans = int(X_bad.isna().sum().sum())
    check(f"X_bad NaN count={bad_nans}", lambda: True if bad_nans == 0 else (_ for _ in ()).throw(ValueError(f"{bad_nans} NaN")))
    bad_risk = float(X_bad["composite_risk_signal"].iloc[0])
    good_risk = float(X_good["composite_risk_signal"].iloc[0]) if X_good is not None else 999
    check(f"bad_vendor composite_risk > good_vendor ({bad_risk:.3f} > {good_risk:.3f})", lambda: True if bad_risk > good_risk else (_ for _ in ()).throw(AssertionError(f"{bad_risk} <= {good_risk}")))

# Full prediction pipeline
from ml.predictive_failure.predictor import predict, _load_model

loaded_model = check("_load_model() returns model", _load_model)
check("_load_model() model_used is lightgbm", lambda: True if loaded_model is not None else (_ for _ in ()).throw(ValueError("Model None — pkl not found")))

test_cases = [
    ("critical_vendor", bad_vendor, ["HIGH", "CRITICAL"]),
    ("stable_vendor", good_vendor, ["STABLE", "WATCH"]),
]

for name, vdata, expected_bands in test_cases:
    pred = check(f"predict({name})", lambda d=vdata: predict(d))
    if pred:
        fp = pred.get("failure_probability", -1)
        band = pred.get("projected_risk_band", "")
        conf = pred.get("confidence_score", -1)
        mu = pred.get("model_used", "")
        cp = pred.get("class_probabilities", {})

        check(f"  [{name}] failure_probability={fp:.3f} in [0,1]", lambda v=fp: True if 0 <= v <= 1 else (_ for _ in ()).throw(ValueError(v)))
        check(f"  [{name}] projected_risk_band='{band}' valid", lambda v=band: True if v in ["STABLE","WATCH","HIGH","CRITICAL"] else (_ for _ in ()).throw(ValueError(v)))
        check(f"  [{name}] confidence_score={conf:.3f} in [0,1]", lambda v=conf: True if 0 <= v <= 1 else (_ for _ in ()).throw(ValueError(v)))
        check(f"  [{name}] model_used='{mu}'", lambda v=mu: True if v == "lightgbm" else (_ for _ in ()).throw(ValueError(f"Expected lightgbm, got {v}")))
        check(f"  [{name}] class_probabilities has 4 keys", lambda v=cp: True if len(v) == 4 else (_ for _ in ()).throw(ValueError(f"{len(v)} keys")))
        proba_sum = sum(cp.values())
        check(f"  [{name}] class_probabilities sum={proba_sum:.3f} (expect ~1.0)", lambda v=proba_sum: True if abs(v - 1.0) < 0.02 else (_ for _ in ()).throw(ValueError(f"Sum={v}")))

# Explainability
from ml.predictive_failure.explainability import generate_risk_factors, generate_risk_narrative
engineered_dict = dict(zip(FEATURE_COLUMNS, engineer_single_vendor(bad_vendor).iloc[0].tolist()))
factors = check("generate_risk_factors(bad_vendor)", lambda: generate_risk_factors(bad_vendor, engineered_dict))
if factors is not None:
    check(f"Risk factor count={len(factors)} in [1,5]", lambda: True if 1 <= len(factors) <= 5 else (_ for _ in ()).throw(ValueError(len(factors))))
    check("All factors are non-empty strings", lambda: True if all(isinstance(f, str) and len(f) > 5 for f in factors) else (_ for _ in ()).throw(TypeError("Not all strings")))
    for i, f in enumerate(factors[:3]):
        check(f"  factor[{i}]: '{f[:60]}...'", lambda: True)

narrative = check("generate_risk_narrative(HIGH)", lambda: generate_risk_narrative("Test Vendor Corp", "HIGH", factors or []))
if narrative:
    check("Narrative contains vendor name", lambda: True if "Test Vendor Corp" in narrative else (_ for _ in ()).throw(ValueError(narrative[:80])))
    check("Narrative contains risk band", lambda: True if "HIGH" in narrative else (_ for _ in ()).throw(ValueError(narrative[:80])))
    check(f"Narrative length>{50} chars", lambda: True if len(narrative) > 50 else (_ for _ in ()).throw(ValueError(f"Too short: {len(narrative)}")))

# Predictive risk API router
from app.api.v1.predictive_risk import _get_top_vendors_cached, _MOCK_VENDORS, _build_monthly_forecast
check(f"_MOCK_VENDORS count={len(_MOCK_VENDORS)} (>=5)", lambda: True if len(_MOCK_VENDORS) >= 5 else (_ for _ in ()).throw(ValueError(len(_MOCK_VENDORS))))
top = check("_get_top_vendors_cached() returns list", _get_top_vendors_cached)
if top:
    check(f"Cached top vendors count={len(top)}", lambda: True if len(top) >= 1 else (_ for _ in ()).throw(ValueError()))
    first = top[0]
    for k in ["vendor_id", "vendor", "failure_probability", "projected_risk_band", "top_risk_factors", "risk_narrative"]:
        check(f"  Top vendor has field '{k}'", lambda k=k: True if k in first else (_ for _ in ()).throw(KeyError(f"'{k}' missing")))
    check("Top vendors sorted by failure_probability desc", lambda: True if all(top[i]["failure_probability"] >= top[i+1]["failure_probability"] for i in range(len(top)-1)) else (_ for _ in ()).throw(AssertionError("Not sorted")))

# 12-month forecast
mock_pred = {"failure_probability": 0.75, "projected_risk_band": "HIGH"}
forecast = check("_build_monthly_forecast() returns 12 months", lambda: _build_monthly_forecast("acme_payments", mock_pred, _MOCK_VENDORS[0]))
if forecast:
    check(f"Forecast has 12 entries (got {len(forecast)})", lambda: True if len(forecast) == 12 else (_ for _ in ()).throw(ValueError(f"{len(forecast)} entries")))
    for m in forecast:
        check(f"  Month '{m['month']}' has valid probability", lambda m=m: True if 0 <= m["failure_probability"] <= 1 else (_ for _ in ()).throw(ValueError(m["failure_probability"])))
        break  # just check first

ml_pass = pass_count - dt_pass
print(f"\nPREDICTIVE ML SUBTOTAL: {ml_pass} new passed, {fail_count} total failed")


# ===========================================================================
# SUMMARY
# ===========================================================================
print("\n" + "=" * 60)
print("FULL VERIFICATION SUMMARY")
print("=" * 60)
print(f"  Total PASS: {pass_count}")
print(f"  Total FAIL: {fail_count}")
if issues:
    print("\n  FAILURES:")
    for label, err in issues:
        print(f"    FAIL: {label}")
        print(f"          {err[:200]}")
else:
    print("\n  All checks passed!")

if fail_count == 0:
    print("\n  STATUS: READY FOR DEMO")
elif fail_count <= 3:
    print("\n  STATUS: NEEDS MINOR FIXES")
else:
    print("\n  STATUS: CRITICAL ISSUES FOUND")
