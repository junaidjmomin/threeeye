import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Report } from "@/data/types";

export interface ReportDetail extends Report {
  content: string | null;
  generatedBy?: string;
}

export interface GenerateReportPayload {
  reportType: string;
  vendor_id?: string | null;
  period: string;
}

export function useReports() {
  return useQuery<Report[]>({
    queryKey: ["reports"],
    queryFn: () => api.get("/reports").then((r) => r.data),
  });
}

export function useReport(reportId: string | null) {
  return useQuery<ReportDetail>({
    queryKey: ["reports", reportId],
    queryFn: () => api.get(`/reports/${reportId}`).then((r) => r.data),
    enabled: !!reportId,
  });
}

export function useGenerateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reportType, ...body }: GenerateReportPayload) =>
      api.post(`/reports/generate/${reportType}`, body).then((r) => r.data),
    onSuccess: (report) => {
      qc.invalidateQueries({ queryKey: ["reports"] });
      if (report?.id) qc.invalidateQueries({ queryKey: ["reports", report.id] });
    },
  });
}
