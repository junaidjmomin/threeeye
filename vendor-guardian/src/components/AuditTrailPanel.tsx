import {
  Activity,
  Archive,
  Bell,
  Brain,
  CheckCircle2,
  ClipboardList,
  FileSearch,
  Flag,
  FlaskConical,
  Radio,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import type { ElementType } from "react";
import type { AuditEvent } from "@/hooks/api/useAuditTrail";

interface AuditTrailPanelProps {
  events: AuditEvent[];
  loading?: boolean;
  title?: string;
}

const actionIcons: Record<string, ElementType> = {
  SIGNAL_DETECTED: Radio,
  SIGNAL_PARSED: FileSearch,
  INCIDENT_CREATED: Bell,
  INCIDENT_CLASSIFIED: ClipboardList,
  INCIDENT_ESCALATED: Flag,
  INCIDENT_ASSIGNED: UserCheck,
  INCIDENT_UPDATED: Activity,
  INCIDENT_MITIGATED: ShieldCheck,
  INCIDENT_RESOLVED: CheckCircle2,
  INCIDENT_ARCHIVED: Archive,
  RECOMMENDATION_GENERATED: Brain,
  SCORE_CHANGED: Activity,
  CERT_IN_CLOCK_ACTIVATED: Bell,
  RULE_TRIGGERED: Flag,
  SIMULATION_INJECTED: FlaskConical,
};

const actionColors: Record<string, string> = {
  INCIDENT_CREATED: "text-orange-600",
  INCIDENT_ESCALATED: "text-risk-high",
  CERT_IN_CLOCK_ACTIVATED: "text-risk-high",
  RULE_TRIGGERED: "text-risk-watch-foreground",
  INCIDENT_RESOLVED: "text-risk-stable-foreground",
  INCIDENT_MITIGATED: "text-cyan-700",
  RECOMMENDATION_GENERATED: "text-primary",
  INCIDENT_ASSIGNED: "text-blue-600",
  SIMULATION_INJECTED: "text-cyan-700",
};

function formatTimestamp(ts: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return ts.slice(0, 19).replace("T", " ");
  }
}

export default function AuditTrailPanel({
  events,
  loading,
  title = "Audit Trail",
}: AuditTrailPanelProps) {
  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-white p-4 shadow-sm">
        <div className="text-xs text-muted-foreground animate-pulse">Loading audit trail...</div>
      </div>
    );
  }

  if (!events || events.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-white p-6 text-center shadow-sm">
        <ClipboardList className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
        <div className="text-sm text-muted-foreground">No audit events yet</div>
        <div className="text-xs text-muted-foreground/80 mt-1">
          Events will appear here as the system processes signals
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <div className="text-xs font-display font-semibold text-muted-foreground uppercase tracking-wider">
          {title}
        </div>
        <div className="text-xs text-muted-foreground">{events.length} events</div>
      </div>

      <div className="divide-y divide-border max-h-96 overflow-y-auto font-mono">
        {events.map((event) => {
          const Icon = actionIcons[event.action] || Activity;
          const color = actionColors[event.action] || "text-muted-foreground";

          return (
            <div key={event.id} className="px-4 py-2 hover:bg-muted/60 transition-colors">
              <div className="flex gap-2 items-start">
                <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${color}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-bold ${color}`}>
                      {event.action.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      / {event.vendor_name}
                    </span>
                    {event.regulatory_flag && (
                      <span className="text-xs px-1 py-0.5 rounded-full bg-risk-high/10 text-risk-high border border-risk-high/20">
                        {event.regulatory_flag}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed break-words">
                    {event.detail}
                  </p>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="text-xs text-muted-foreground/80">
                      by {event.actor}
                    </span>
                    <span className="text-xs text-muted-foreground/80">
                      {formatTimestamp(event.timestamp)}
                    </span>
                    {event.incident_id && (
                      <span className="text-xs text-muted-foreground/70">
                        #{event.incident_id.slice(0, 8)}
                      </span>
                    )}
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
