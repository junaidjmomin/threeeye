/**
 * Predictive Risk API hooks.
 *
 * Consumes:
 *   GET  /api/v1/predictive-risk/top-vendors      → top-risk vendor list
 *   GET  /api/v1/predictive-risk/forecast/{id}   → 12-month trajectory
 *   POST /api/v1/predictive-risk/analyze          → on-demand vendor analysis
 */

import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────

export interface TopRiskVendor {
  vendor_id: string;
  vendor: string;
  failure_probability: number;
  projected_risk_band: "STABLE" | "WATCH" | "HIGH" | "CRITICAL";
  confidence_score: number;
  top_risk_factors: string[];
  risk_narrative: string;
  risk_projection_window: string;
  model_used: string;
}

export interface ForecastPoint {
  month: string;
  failure_probability: number;
  projected_risk_band: string;
}

export interface VendorForecast {
  vendor_id: string;
  vendor_name: string;
  current_risk_band: string;
  monthly_forecast: ForecastPoint[];
  trend_direction: "IMPROVING" | "STABLE" | "DETERIORATING";
}

export interface AnalyzeRequest {
  vendor_name?: string;
  sla_score?: number;
  cybersecurity_score?: number;
  incident_count?: number;
  financial_health?: number;
  compliance_score?: number;
  downtime_hours?: number;
  regulatory_flags?: number;
  patching_delay_days?: number;
  audit_findings?: number;
  risk_trend?: number;
  vendor_tier?: string;
  previous_incidents?: number;
}

export interface AnalyzeResponse {
  vendor: string;
  failure_probability: number;
  projected_risk_band: string;
  confidence_score: number;
  top_risk_factors: string[];
  risk_narrative: string;
  risk_projection_window: string;
  model_used: string;
}

// ── Hooks ──────────────────────────────────────────────────────────────────

/** Returns top vendors sorted by failure probability for the forecast page. */
export function useTopRiskVendors() {
  return useQuery<TopRiskVendor[]>({
    queryKey: ["predictive-risk", "top-vendors"],
    queryFn: () => api.get("/predictive-risk/top-vendors").then((r) => r.data),
    staleTime: 60 * 1000, // 1 min
  });
}

/** Returns 12-month monthly forecast for a specific vendor. */
export function useVendorForecast(vendorId: string | null) {
  return useQuery<VendorForecast>({
    queryKey: ["predictive-risk", "forecast", vendorId],
    queryFn: () =>
      api.get(`/predictive-risk/forecast/${vendorId}`).then((r) => r.data),
    enabled: vendorId !== null,
    staleTime: 60 * 1000,
  });
}

/** Mutation for on-demand vendor analysis via POST. */
export function useAnalyzeVendor() {
  return useMutation<AnalyzeResponse, Error, AnalyzeRequest>({
    mutationFn: (payload) =>
      api.post("/predictive-risk/analyze", payload).then((r) => r.data),
  });
}
