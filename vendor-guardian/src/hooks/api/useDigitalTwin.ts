/**
 * Digital Twin API hooks.
 *
 * Consumes:
 *   GET /api/v1/digital-twin/vendors         → vendor list for dropdown
 *   GET /api/v1/digital-twin/graph           → full graph for D3 visualization
 *   GET /api/v1/digital-twin/simulate/{id}   → blast radius simulation result
 */

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────

export interface DigitalTwinVendor {
  id: string;
  name: string;
  type: string;
  criticality: number;
  risk_band: string;
  category: string;
}

export interface GraphNode {
  id: string;
  name: string;
  type: "vendor" | "banking_service" | "infrastructure" | "regulatory_dependency";
  criticality: number;
  risk_band: string;
  category: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
  type: "direct" | "indirect" | "regulatory";
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface RegulatoryExposure {
  cert_in_risk: string;
  dpdp_impact: string;
  rbi_reporting_risk: string;
}

export interface SimulationResult {
  vendor: string;
  vendor_id: string;
  blast_radius: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  criticality_score: number;
  impacted_systems: string[];
  impacted_system_ids: string[];
  downstream_vendors: string[];
  downstream_vendor_ids: string[];
  regulatory_exposure: RegulatoryExposure;
  estimated_operational_degradation: string;
  propagation_hops: number;
  total_nodes_affected: number;
  simulation_timestamp: string | null;
}

// ── Hooks ──────────────────────────────────────────────────────────────────

/** Returns all vendor nodes for the simulation dropdown selector. */
export function useDigitalTwinVendors() {
  return useQuery<DigitalTwinVendor[]>({
    queryKey: ["digital-twin", "vendors"],
    queryFn: () => api.get("/digital-twin/vendors").then((r) => r.data),
    staleTime: 5 * 60 * 1000, // 5 min — graph topology doesn't change during demo
  });
}

/** Returns the full dependency graph (nodes + edges) for D3 visualization. */
export function useDigitalTwinGraph() {
  return useQuery<GraphData>({
    queryKey: ["digital-twin", "graph"],
    queryFn: () => api.get("/digital-twin/graph").then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Runs blast radius simulation for a given vendor.
 * enabled=false by default — only fetches when vendorId is set and
 * the user clicks "Simulate Failure".
 */
export function useSimulateFailure(vendorId: string | null, enabled: boolean) {
  return useQuery<SimulationResult>({
    queryKey: ["digital-twin", "simulate", vendorId],
    queryFn: () =>
      api.get(`/digital-twin/simulate/${vendorId}`).then((r) => r.data),
    enabled: enabled && vendorId !== null,
    staleTime: 0, // Always fresh — each simulation is a distinct event
    retry: 1,
  });
}
