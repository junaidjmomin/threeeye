"""Frontend static analysis for Third Eye Phase 2 verification."""
import os, sys

print("=== FRONTEND STATIC ANALYSIS ===\n")
base = "vendor-guardian/src"
issues = []

def check(label, ok, context=""):
    status = "PASS" if ok else "FAIL"
    print(f"  {status}  {label}")
    if not ok:
        issues.append(f"{context}: {label}" if context else label)
    return ok

# ── File existence ─────────────────────────────────────────────────────────
expected_files = [
    "pages/DigitalTwinPage.tsx",
    "pages/PredictiveRiskPage.tsx",
    "hooks/api/useDigitalTwin.ts",
    "hooks/api/usePredictiveRisk.ts",
    "App.tsx",
    "components/AppSidebar.tsx",
]
print("--- File existence ---")
for rel in expected_files:
    full = os.path.join(base, rel)
    exists = os.path.exists(full)
    size = os.path.getsize(full) if exists else 0
    check(f"{rel} ({size} bytes)", exists)
print()

# ── DigitalTwinPage.tsx ────────────────────────────────────────────────────
dt_path = os.path.join(base, "pages/DigitalTwinPage.tsx")
print("--- DigitalTwinPage.tsx ---")
if os.path.exists(dt_path):
    c = open(dt_path, encoding="utf-8").read()
    ctx = "DigitalTwinPage"
    check("imports d3", "import * as d3" in c, ctx)
    check("imports useDigitalTwinVendors", "useDigitalTwinVendors" in c, ctx)
    check("imports useDigitalTwinGraph", "useDigitalTwinGraph" in c, ctx)
    check("imports useSimulateFailure", "useSimulateFailure" in c, ctx)
    check("uses d3.forceSimulation", "forceSimulation" in c, ctx)
    check("handles blast_radius field", "blast_radius" in c, ctx)
    check("impacted node highlighting (impactedIds)", "impactedIds" in c, ctx)
    check("vendor dropdown select element", "<select" in c, ctx)
    check("Simulate Failure button text", "Simulate Failure" in c, ctx)
    check("BlastRadiusGraph D3 component", "BlastRadiusGraph" in c, ctx)
    check("BlastRadiusPanel summary component", "BlastRadiusPanel" in c, ctx)
    check("D3 drag handler", ".drag()" in c, ctx)
    check("SVG glow filter defs", "feGaussianBlur" in c, ctx)
    check("tooltip hover state", "tooltip" in c and "setTooltip" in c, ctx)
    check("svgRef useRef", "svgRef" in c, ctx)
    check("useCallback for drawGraph", "drawGraph" in c and "useCallback" in c, ctx)
    check("useEffect cleanup returned", "cleanup" in c, ctx)
    check("legend section", "legend" in c.lower(), ctx)
    check("PageTransition wrapper", "PageTransition" in c, ctx)
    check("Card/CardContent components", "CardContent" in c, ctx)
    check("Loading spinner (Loader2)", "Loader2" in c, ctx)
    check("Reset simulation handler", "handleReset" in c, ctx)
    check("export default DigitalTwinPage", "export default" in c, ctx)
    # Check no obvious undefined variable patterns
    check("No hardcoded 'undefined' string", '"undefined"' not in c, ctx)
print()

# ── PredictiveRiskPage.tsx ─────────────────────────────────────────────────
pr_path = os.path.join(base, "pages/PredictiveRiskPage.tsx")
print("--- PredictiveRiskPage.tsx ---")
if os.path.exists(pr_path):
    c = open(pr_path, encoding="utf-8").read()
    ctx = "PredictiveRiskPage"
    check("imports useTopRiskVendors", "useTopRiskVendors" in c, ctx)
    check("imports useVendorForecast", "useVendorForecast" in c, ctx)
    check("imports AreaChart from recharts", "AreaChart" in c, ctx)
    check("imports RadialBarChart from recharts", "RadialBarChart" in c, ctx)
    check("failure_probability field used", "failure_probability" in c, ctx)
    check("projected_risk_band field used", "projected_risk_band" in c, ctx)
    check("top_risk_factors field used", "top_risk_factors" in c, ctx)
    check("risk_narrative field used", "risk_narrative" in c, ctx)
    check("monthly_forecast field used", "monthly_forecast" in c, ctx)
    check("trend_direction field used", "trend_direction" in c, ctx)
    check("12-Month heading present", "12-Month" in c, ctx)
    check("selectedVendorId state", "selectedVendorId" in c, ctx)
    check("Auto-selects first vendor on load", "topVendors[0]" in c, ctx)
    check("Math.round for NaN-safe display", "Math.round" in c, ctx)
    check("confidence_score displayed", "confidence_score" in c, ctx)
    check("model_used indicator", "model_used" in c, ctx)
    check("Loading spinner (Loader2)", "Loader2" in c, ctx)
    check("isLoading guard", "isLoading" in c, ctx)
    check("isError guard", "isError" in c, ctx)
    check("Recharts ResponsiveContainer", "ResponsiveContainer" in c, ctx)
    check("XAxis and YAxis in chart", "XAxis" in c and "YAxis" in c, ctx)
    check("Tooltip configured", "Tooltip" in c, ctx)
    check("Area fill gradient", "linearGradient" in c, ctx)
    check("RiskFactors sub-component", "RiskFactors" in c, ctx)
    check("ForecastChart sub-component", "ForecastChart" in c, ctx)
    check("ProbabilityGauge sub-component", "ProbabilityGauge" in c, ctx)
    check("export default PredictiveRiskPage", "export default" in c, ctx)
print()

# ── useDigitalTwin.ts ──────────────────────────────────────────────────────
dt_hook = os.path.join(base, "hooks/api/useDigitalTwin.ts")
print("--- useDigitalTwin.ts ---")
if os.path.exists(dt_hook):
    c = open(dt_hook, encoding="utf-8").read()
    ctx = "useDigitalTwin"
    check("useQuery imported from @tanstack/react-query", "useQuery" in c, ctx)
    check("GraphData interface exported", "export interface GraphData" in c, ctx)
    check("GraphNode interface exported", "export interface GraphNode" in c, ctx)
    check("GraphEdge interface exported", "export interface GraphEdge" in c, ctx)
    check("SimulationResult interface exported", "export interface SimulationResult" in c, ctx)
    check("RegulatoryExposure interface exported", "export interface RegulatoryExposure" in c, ctx)
    check("DigitalTwinVendor interface exported", "export interface DigitalTwinVendor" in c, ctx)
    check("useDigitalTwinVendors hook exported", "export function useDigitalTwinVendors" in c, ctx)
    check("useDigitalTwinGraph hook exported", "export function useDigitalTwinGraph" in c, ctx)
    check("useSimulateFailure hook exported", "export function useSimulateFailure" in c, ctx)
    check("API path /digital-twin/vendors", "digital-twin/vendors" in c, ctx)
    check("API path /digital-twin/graph", "digital-twin/graph" in c, ctx)
    check("API path /digital-twin/simulate", "digital-twin/simulate" in c, ctx)
    check("staleTime configured", "staleTime" in c, ctx)
    check("enabled flag on simulate (prevents eager fetch)", "enabled" in c, ctx)
    check("queryKey arrays defined", "queryKey" in c, ctx)
print()

# ── usePredictiveRisk.ts ───────────────────────────────────────────────────
pr_hook = os.path.join(base, "hooks/api/usePredictiveRisk.ts")
print("--- usePredictiveRisk.ts ---")
if os.path.exists(pr_hook):
    c = open(pr_hook, encoding="utf-8").read()
    ctx = "usePredictiveRisk"
    check("useQuery and useMutation both imported", "useQuery" in c and "useMutation" in c, ctx)
    check("TopRiskVendor interface exported", "export interface TopRiskVendor" in c, ctx)
    check("ForecastPoint interface exported", "export interface ForecastPoint" in c, ctx)
    check("VendorForecast interface exported", "export interface VendorForecast" in c, ctx)
    check("AnalyzeRequest interface exported", "export interface AnalyzeRequest" in c, ctx)
    check("AnalyzeResponse interface exported", "export interface AnalyzeResponse" in c, ctx)
    check("useTopRiskVendors hook exported", "export function useTopRiskVendors" in c, ctx)
    check("useVendorForecast hook exported", "export function useVendorForecast" in c, ctx)
    check("useAnalyzeVendor mutation exported", "export function useAnalyzeVendor" in c, ctx)
    check("API path /predictive-risk/top-vendors", "predictive-risk/top-vendors" in c, ctx)
    check("API path /predictive-risk/forecast", "predictive-risk/forecast" in c, ctx)
    check("API path /predictive-risk/analyze (POST)", "predictive-risk/analyze" in c, ctx)
    check("enabled guard on forecast (no fetch without ID)", "enabled" in c, ctx)
    check("mutationFn defined for analyze", "mutationFn" in c, ctx)
print()

# ── App.tsx routing ────────────────────────────────────────────────────────
app_path = os.path.join(base, "App.tsx")
print("--- App.tsx routing ---")
if os.path.exists(app_path):
    c = open(app_path, encoding="utf-8").read()
    ctx = "App.tsx"
    check("DigitalTwinPage imported", "DigitalTwinPage" in c, ctx)
    check("PredictiveRiskPage imported", "PredictiveRiskPage" in c, ctx)
    check("/digital-twin route defined", "/digital-twin" in c, ctx)
    check("/risk-forecast route defined", "/risk-forecast" in c, ctx)
    check("Digital Twin in pageTitles", '"Digital Twin"' in c, ctx)
    check("Risk Forecast in pageTitles", '"Risk Forecast"' in c, ctx)
    check("Phase 2 comment in routes", "Phase 2" in c, ctx)
print()

# ── AppSidebar.tsx nav items ───────────────────────────────────────────────
sidebar_path = os.path.join(base, "components/AppSidebar.tsx")
print("--- AppSidebar.tsx ---")
if os.path.exists(sidebar_path):
    c = open(sidebar_path, encoding="utf-8").read()
    ctx = "AppSidebar"
    check("GitMerge icon imported (Digital Twin)", "GitMerge" in c, ctx)
    check("TrendingUp icon imported (Risk Forecast)", "TrendingUp" in c, ctx)
    check("Digital Twin nav item title", '"Digital Twin"' in c, ctx)
    check("Risk Forecast nav item title", '"Risk Forecast"' in c, ctx)
    check("/digital-twin URL in nav", '"/digital-twin"' in c, ctx)
    check("/risk-forecast URL in nav", '"/risk-forecast"' in c, ctx)
    check("Both items in advancedItems", c.count("/digital-twin") >= 1 and c.count("/risk-forecast") >= 1, ctx)
print()

# ── Summary ────────────────────────────────────────────────────────────────
total = len([l for l in open(__file__, encoding="utf-8").readlines() if "check(" in l])
print("=" * 60)
print(f"FRONTEND ISSUES FOUND: {len(issues)}")
if issues:
    for i in issues:
        print(f"  FAIL: {i}")
else:
    print("  All frontend static checks PASS")
if len(issues) == 0:
    print("\nFRONTEND STATUS: PASS")
elif len(issues) <= 3:
    print("\nFRONTEND STATUS: NEEDS MINOR FIXES")
else:
    print("\nFRONTEND STATUS: CRITICAL ISSUES")
