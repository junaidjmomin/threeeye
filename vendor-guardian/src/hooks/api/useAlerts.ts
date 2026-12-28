import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Alert, RiskBand } from "@/data/types";

export function useAlerts(filters?: { severity?: RiskBand; status?: string; vendor_id?: string }) {
  return useQuery<Alert[]>({
    queryKey: ["alerts", filters],
    queryFn: () =>
      api
        .get("/alerts", {
          params: {
            severity: filters?.severity,
            status_filter: filters?.status,
            vendor_id: filters?.vendor_id,
          },
        })
        .then((r) => r.data),
  });
}

export function useAlert(id: string | null) {
  return useQuery<Alert>({
    queryKey: ["alerts", id],
    queryFn: () => api.get(`/alerts/${id}`).then((r) => r.data),
    enabled: !!id,
  });
}

export function useUpdateAlertStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, assignedTo }: { id: string; status: Alert["status"]; assignedTo?: string }) =>
      api.patch(`/alerts/${id}/status`, { status, assigned_to: assignedTo }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["alerts"] });
      qc.invalidateQueries({ queryKey: ["alerts", vars.id] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });
}
