import React from "react";
import { AlertTriangle, X } from "lucide-react";
import type { Incident } from "@/hooks/api/useRecommendations";

interface IncidentBannerProps {
  incidents: Incident[];
  onViewIncident?: (incident: Incident) => void;
}

const riskBandColors: Record<string, string> = {
  critical: "bg-risk-high/10 border-risk-high/25 text-risk-high",
  high: "bg-orange-50 border-orange-200 text-orange-700",
  watch: "bg-risk-watch/10 border-risk-watch/25 text-risk-watch-foreground",
  stable: "bg-risk-stable/10 border-risk-stable/25 text-risk-stable-foreground",
};

export default function IncidentBanner({
  incidents,
  onViewIncident,
}: IncidentBannerProps) {
  const [dismissed, setDismissed] = React.useState<Set<string>>(new Set());

  const active = incidents.filter(
    (incident) =>
      !dismissed.has(incident.id) &&
      ["DETECTED", "CLASSIFIED", "ESCALATED", "ASSIGNED", "IN_PROGRESS"].includes(
        incident.state
      ) &&
      incident.risk_band === "critical"
  );

  if (active.length === 0) return null;

  return (
    <div className="space-y-2 mb-4">
      {active.slice(0, 3).map((incident) => {
        const colorClass = riskBandColors[incident.risk_band] || riskBandColors.high;

        return (
          <div
            key={incident.id}
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border ${colorClass}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 animate-pulse" />
              <div className="min-w-0">
                <span className="text-xs font-bold uppercase tracking-wide mr-2">
                  Critical Incident
                </span>
                <span className="text-xs font-medium">
                  {incident.vendor_name}
                </span>
                <span className="text-xs opacity-70 ml-2">
                  / {incident.signal_type?.replace(/_/g, " ")}
                </span>
                <p className="text-xs opacity-75 truncate mt-0.5">
                  {incident.summary}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onViewIncident && (
                <button
                  onClick={() => onViewIncident(incident)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-md bg-white/80 hover:bg-white transition-colors shadow-sm"
                >
                  View
                </button>
              )}
              <button
                onClick={() =>
                  setDismissed((prev) => new Set([...prev, incident.id]))
                }
                className="rounded-md p-1 text-current/50 hover:text-current hover:bg-white/60 transition-colors"
                aria-label="Dismiss incident banner"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
