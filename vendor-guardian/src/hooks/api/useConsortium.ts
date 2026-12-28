import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ConsortiumNode, ConsortiumSignal } from "@/data/types";

export function useConsortiumNodes() {
  return useQuery<ConsortiumNode[]>({
    queryKey: ["consortium", "nodes"],
    queryFn: () => api.get("/consortium/nodes").then((r) => r.data),
  });
}

export function useConsortiumSignals() {
  return useQuery<ConsortiumSignal[]>({
    queryKey: ["consortium", "signals"],
    queryFn: () => api.get("/consortium/signals").then((r) => r.data),
  });
}
