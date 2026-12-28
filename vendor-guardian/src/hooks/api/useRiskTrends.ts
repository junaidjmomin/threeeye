import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

interface RiskTrendPoint {
  date: string;
  score: number;
  critical: number;
  high: number;
  watch: number;
}

export function useRiskTrends(days: number = 30) {
  return useQuery<RiskTrendPoint[]>({
    queryKey: ["risk-trends", days],
    queryFn: () => api.get("/risk-trends", { params: { days } }).then((r) => r.data),
  });
}
