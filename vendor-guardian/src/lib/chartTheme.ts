export const chartTheme = {
  text: "#374151",
  mutedText: "#6b7280",
  faintText: "#9ca3af",
  grid: "#e5e7eb",
  border: "#e5e7eb",
  panel: "#ffffff",
  panelMuted: "#f9fafb",
  primary: "#7c3aed",
  primarySoft: "#ede9fe",
  cyan: "#06b6d4",
  stable: "#10b981",
  watch: "#f59e0b",
  high: "#ef4444",
  critical: "#b91c1c",
  tooltipBg: "#1f2937",
  tooltipText: "#ffffff",
};

export const riskFillColors: Record<string, string> = {
  critical: chartTheme.critical,
  high: chartTheme.high,
  watch: chartTheme.watch,
  stable: chartTheme.stable,
};

export function scoreColor(score: number) {
  if (score <= 24) return chartTheme.critical;
  if (score <= 49) return chartTheme.high;
  if (score <= 74) return chartTheme.watch;
  return chartTheme.stable;
}
