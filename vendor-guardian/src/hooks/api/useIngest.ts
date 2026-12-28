import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface IngestSource {
  id: string;
  sourceName: string;
}

export interface IngestSourcesResponse {
  sources: IngestSource[];
}

export interface IngestTestResult {
  source: string;
  fetched: number;
  normalized: number;
  dispatched: number;
  dispatchEnabled: boolean;
}

export function useIngestSources() {
  return useQuery<IngestSourcesResponse>({
    queryKey: ["ingest-sources"],
    queryFn: () => api.get("/ingest/sources").then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

export function useTestIngestSource() {
  return useMutation<IngestTestResult, Error, { source: string; dispatch: boolean }>({
    mutationFn: ({ source, dispatch }) =>
      api.post(`/ingest/test/${source}`, null, { params: { dispatch } }).then((r) => r.data),
  });
}
