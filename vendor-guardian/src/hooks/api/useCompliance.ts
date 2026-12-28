import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ComplianceStatus } from "@/data/types";

export function useCompliance() {
  return useQuery<ComplianceStatus[]>({
    queryKey: ["compliance"],
    queryFn: () => api.get("/compliance").then((r) => r.data),
  });
}

export function useRefreshCompliance() {
  const qc = useQueryClient();
  return useMutation<ComplianceStatus[]>({
    mutationFn: () => api.post("/compliance/refresh").then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["compliance"] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });
}
