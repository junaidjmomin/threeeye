import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface Signal {
  id: string;
  vendor_id: string | null;
  source: string;
  source_url: string | null;
  parsed_dimension: string | null;
  parsed_severity: number | null;
  parsed_summary: string | null;
  signal_type: string | null;
  regulatory_flag: string | null;
  confidence: number | null;
  is_processed: boolean;
  created_at: string;
}

export function useSignalFeed(limit = 50, signal_type?: string) {
  return useQuery<Signal[]>({
    queryKey: ["signal-feed", limit, signal_type],
    queryFn: () =>
      api
        .get("/signals/feed", { params: { limit, signal_type } })
        .then((r) => r.data),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useVendorSignals(vendor_id: string, limit = 20) {
  return useQuery<Signal[]>({
    queryKey: ["vendor-signals", vendor_id, limit],
    queryFn: () =>
      api
        .get(`/signals/vendor/${vendor_id}`, { params: { limit } })
        .then((r) => r.data),
    enabled: !!vendor_id,
    staleTime: 15_000,
  });
}
