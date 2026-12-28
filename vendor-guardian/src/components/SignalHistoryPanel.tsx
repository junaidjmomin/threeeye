import { Radio, ShieldCheck } from "lucide-react";
import type { Signal } from "@/hooks/api/useSignals";

interface SignalHistoryPanelProps {
  signals: Signal[];
  loading?: boolean;
}

const severityColors: Record<number, string> = {
  9: "text-risk-high",
  8: "text-risk-high",
  7: "text-orange-600",
  6: "text-orange-600",
  5: "text-risk-watch-foreground",
  4: "text-risk-watch-foreground",
  3: "text-blue-600",
  2: "text-blue-600",
  1: "text-risk-stable-foreground",
};

const signalTypeLabels: Record<string, string> = {
  CRITICAL_BREACH: "Critical Breach",
  DATA_LEAK: "Data Leak",
  REGULATORY_ACTION: "Regulatory Action",
  OPERATIONAL_FAILURE: "Operational Failure",
  FINANCIAL_DISTRESS: "Financial Distress",
  NEGATIVE_NEWS: "Negative News",
  CERT_IN_ADVISORY: "CERT-In Advisory",
  MCA_ANOMALY: "MCA Anomaly",
  FOURTH_PARTY_RISK: "4th-Party Risk",
  UNKNOWN: "Signal",
};

const sourceLabels: Record<string, string> = {
  news_feed: "News",
  cert_in: "CERT-In",
  rbi_enforcement: "RBI",
  cve_nvd: "CVE/NVD",
  mca21: "MCA21",
  shodan: "Shodan",
  hibp: "HIBP",
  dark_web_stub: "Dark Web",
  manual: "Manual",
  sla_monitor: "SLA Monitor",
  simulation: "Simulation",
};

function formatRelativeTime(ts: string): string {
  try {
    const diff = Date.now() - new Date(ts).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  } catch {
    return "";
  }
}

export default function SignalHistoryPanel({
  signals,
  loading,
}: SignalHistoryPanelProps) {
  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-white p-4 shadow-sm">
        <div className="text-xs text-muted-foreground animate-pulse">Loading signals...</div>
      </div>
    );
  }

  if (!signals || signals.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-white p-6 text-center shadow-sm">
        <Radio className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
        <div className="text-sm text-muted-foreground">No signals detected yet</div>
        <div className="text-xs text-muted-foreground/80 mt-1">
          Use the Simulate Incident button to inject a demo signal
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <div className="text-xs font-display font-semibold text-muted-foreground uppercase tracking-wider">
          Signal History / {signals.length} signals
        </div>
      </div>
      <div className="divide-y divide-border max-h-80 overflow-y-auto">
        {signals.map((signal) => {
          const severity = signal.parsed_severity ?? 5;
          const severityColor = severityColors[severity] || severityColors[5];
          const label = signalTypeLabels[signal.signal_type ?? "UNKNOWN"] || "Signal";
          const sourceLabel = sourceLabels[signal.source] || signal.source;

          return (
            <div key={signal.id} className="px-4 py-2.5 hover:bg-muted/60 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`h-2 w-2 rounded-full bg-current ${severityColor}`} />
                    <span className="text-xs font-medium text-foreground">
                      {label}
                    </span>
                    {signal.regulatory_flag && (
                      <span className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full bg-risk-high/10 text-risk-high border border-risk-high/20">
                        <ShieldCheck className="h-3 w-3" />
                        {signal.regulatory_flag}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {sourceLabel}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2 leading-relaxed">
                    {signal.parsed_summary || signal.signal_type || "No summary"}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-sm font-bold ${severityColor}`}>{severity}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatRelativeTime(signal.created_at)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
