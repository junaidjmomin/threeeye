import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { WorkflowItem } from "@/data/types";

export function useWorkflows(filters?: { status?: string; priority?: string }) {
  return useQuery<WorkflowItem[]>({
    queryKey: ["workflows", filters],
    queryFn: () =>
      api
        .get("/workflows", {
          params: { status_filter: filters?.status, priority: filters?.priority },
        })
        .then((r) => r.data),
  });
}

export function useWorkflow(id: string | null) {
  return useQuery<WorkflowItem>({
    queryKey: ["workflows", id],
    queryFn: () => api.get(`/workflows/${id}`).then((r) => r.data),
    enabled: !!id,
  });
}

export function useUpdateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      resolution,
    }: {
      id: string;
      status?: string;
      resolution?: string;
      assignedTo?: string | null;
    }) => api.patch(`/workflows/${id}`, { status, resolution, assignedTo }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      qc.invalidateQueries({ queryKey: ["workflows", vars.id] });
    },
  });
}

export function useCreateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      vendorId: string;
      title: string;
      priority?: string;
      assignedTo?: string | null;
      assignedRole?: string | null;
      dueDate?: string | null;
    }) => api.post("/workflows", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
    },
  });
}

export function useDeleteWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/workflows/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
    },
  });
}
