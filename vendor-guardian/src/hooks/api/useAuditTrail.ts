import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface AuditEvent {
  id: string;
  incident_id: string | null;
  action: string;
  actor: string;
  vendor_id: string;
  vendor_name: string;
  detail: string;
  signal_type: string | null;
  dimension: string | null;
  regulatory_flag: string | null;
  timestamp: string;
}

export function useRecentAuditEvents(limit = 50) {
  return useQuery<AuditEvent[]>({
    queryKey: ["audit-events", "recent", limit],
    queryFn: () =>
      api.get("/audit/recent", { params: { limit } }).then((r) => r.data),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useVendorAuditTrail(vendor_id: string, limit = 50) {
  return useQuery<AuditEvent[]>({
    queryKey: ["audit-events", "vendor", vendor_id, limit],
    queryFn: () =>
      api
        .get(`/audit/vendor/${vendor_id}`, { params: { limit } })
        .then((r) => r.data),
    enabled: !!vendor_id,
    staleTime: 15_000,
  });
}

export function useIncidentAuditTrail(incident_id: string) {
  return useQuery<AuditEvent[]>({
    queryKey: ["audit-events", "incident", incident_id],
    queryFn: () =>
      api.get(`/audit/incident/${incident_id}`).then((r) => r.data),
    enabled: !!incident_id,
  });
}
