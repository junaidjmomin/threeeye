import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Vendor, RiskBand, ScoreAuditEntry } from "@/data/types";

export function useVendors(filters?: { band?: RiskBand; search?: string; tier?: string }) {
  return useQuery<Vendor[]>({
    queryKey: ["vendors", filters],
    queryFn: () => api.get("/vendors", { params: filters }).then((r) => r.data),
    staleTime: 30_000,
  });
}

export function useVendor(id: string) {
  return useQuery<Vendor>({
    queryKey: ["vendors", id],
    queryFn: () => api.get(`/vendors/${id}`).then((r) => r.data),
    enabled: !!id,
  });
}

export function useVendorHistory(id: string) {
  return useQuery<ScoreAuditEntry[]>({
    queryKey: ["vendors", id, "history"],
    queryFn: () => api.get(`/vendors/${id}/history`).then((r) => r.data),
    enabled: !!id,
  });
}

export function useRescore(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post(`/vendors/${id}/rescore`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendors"] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });
}

export interface VendorWritePayload {
  name: string;
  category: string;
  tier: string;
  contract_expiry?: string | null;
  triggers?: string[];
}

export interface VendorAnalysisResult {
  vendorId?: string;
  vendorName?: string;
  signals?: unknown[];
  oldScore?: number;
  newScore?: number;
  oldBand?: string;
  newBand?: string;
  message?: string;
  [key: string]: unknown;
}

export function useCreateVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: VendorWritePayload) => api.post("/vendors", body).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendors"] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });
}

export function useUpdateVendor(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<VendorWritePayload>) =>
      api.patch(`/vendors/${id}`, body).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendors"] });
      qc.invalidateQueries({ queryKey: ["vendors", id] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });
}

export function useAnalyzeVendorLive(id: string) {
  const qc = useQueryClient();
  return useMutation<VendorAnalysisResult>({
    mutationFn: () => api.post(`/vendors/${id}/analyze`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vendors"] });
      qc.invalidateQueries({ queryKey: ["vendors", id] });
      qc.invalidateQueries({ queryKey: ["vendor-signals", id] });
      qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
  });
}
