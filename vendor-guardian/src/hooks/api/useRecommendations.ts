import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface Recommendation {
  signal_type: string;
  dimension: string;
  vendor_name: string;
  vendor_id: string;
  mitigation_steps: string[];
  escalation_target: string;
  secondary_escalation: string | null;
  urgency: string;
  sla_hours: number;
  cert_in_narrative: string;
  dpdp_impact: string;
  rbi_exposure: string;
  reasoning: string;
  confidence: number;
  generated_by: string;
  generated_at: string;
  regulatory_clock_started: boolean;
}

export interface Incident {
  id: string;
  audit_trail_id: string;
  vendor_id: string;
  vendor_name: string;
  signal_type: string;
  dimension: string;
  severity: number;
  summary: string;
  risk_band: string;
  assigned_to: string;
  assigned_role: string;
  regulatory_flag: string | null;
  state: string;
  recommendation: Recommendation | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  timeline: Array<{
    state: string;
    actor: string;
    note: string;
    timestamp: string;
  }>;
}

export interface SignalInput {
  vendor_id: string;
  vendor_name: string;
  tier?: string;
  composite_score?: number;
  risk_band?: string;
  signal_type: string;
  dimension: string;
  severity: number;
  summary: string;
  regulatory_flag?: string | null;
  rule_triggers?: string[];
  vendor_scores?: Record<string, unknown>;
}

export type CustomSignalInput = Omit<SignalInput, "vendor_scores">;

export function useIncidents(limit = 50, vendor_id?: string) {
  return useQuery<Incident[]>({
    queryKey: ["incidents", limit, vendor_id],
    queryFn: () =>
      api
        .get("/recommendations/incidents", { params: { limit, vendor_id } })
        .then((r) => r.data),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useIncident(incident_id: string) {
  return useQuery<Incident>({
    queryKey: ["incidents", incident_id],
    queryFn: () =>
      api.get(`/recommendations/incidents/${incident_id}`).then((r) => r.data),
    enabled: !!incident_id,
  });
}

export function useVendorRecommendations(vendor_id: string) {
  return useQuery<Incident[]>({
    queryKey: ["incidents", "vendor", vendor_id],
    queryFn: () =>
      api.get("/recommendations/incidents", { params: { vendor_id, limit: 100 } }).then((r) => r.data),
    enabled: !!vendor_id,
    staleTime: 30_000,
  });
}

export function useGenerateRecommendation() {
  const qc = useQueryClient();
  return useMutation<Incident, Error, SignalInput>({
    mutationFn: (payload) => api.post("/recommendations/generate", payload).then((r) => r.data),
    onSuccess: (incident) => {
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["audit-events"] });
      qc.invalidateQueries({ queryKey: ["signal-feed"] });
      if (incident?.vendor_id) {
        qc.invalidateQueries({ queryKey: ["incidents", "vendor", incident.vendor_id] });
      }
    },
  });
}

export function useTransitionIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      incident_id,
      new_state,
      actor,
      note,
    }: {
      incident_id: string;
      new_state: string;
      actor?: string;
      note?: string;
    }) =>
      api
        .post(`/recommendations/incidents/${incident_id}/transition`, {
          new_state,
          actor: actor || "user",
          note: note || "",
        })
        .then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["incidents"] });
    },
  });
}

export function useSimulationScenarios() {
  return useQuery({
    queryKey: ["simulation-scenarios"],
    queryFn: () => api.get("/simulation/scenarios").then((r) => r.data),
    staleTime: Infinity,
  });
}

export function useTriggerScenario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scenario_id: string) =>
      api.post(`/simulation/inject/${scenario_id}?force=true`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["signal-feed"] });
      qc.invalidateQueries({ queryKey: ["audit-events"] });
    },
  });
}

export function useInjectCustomSignal() {
  const qc = useQueryClient();
  return useMutation<Incident, Error, CustomSignalInput>({
    mutationFn: (payload) => api.post("/simulation/inject-custom", payload).then((r) => r.data),
    onSuccess: (incident) => {
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["signal-feed"] });
      qc.invalidateQueries({ queryKey: ["audit-events"] });
      if (incident?.vendor_id) {
        qc.invalidateQueries({ queryKey: ["incidents", "vendor", incident.vendor_id] });
      }
    },
  });
}
