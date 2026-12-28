import {
  Archive,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  Flag,
  ShieldCheck,
  Tag,
  UserCheck,
} from "lucide-react";
import type { ElementType } from "react";
import type { Incident } from "@/hooks/api/useRecommendations";
import { motion } from "framer-motion";

interface WorkflowTimelineProps {
  incident: Incident;
}

const stateStyles: Record<string, string> = {
  DETECTED: "bg-muted text-muted-foreground border-border",
  CLASSIFIED: "bg-blue-50 text-blue-700 border-blue-200",
  ESCALATED: "bg-risk-high/10 text-risk-high border-risk-high/25",
  ASSIGNED: "bg-primary/10 text-primary border-primary/20",
  IN_PROGRESS: "bg-risk-watch/10 text-risk-watch-foreground border-risk-watch/25",
  MITIGATED: "bg-cyan-50 text-cyan-700 border-cyan-200",
  RESOLVED: "bg-risk-stable/10 text-risk-stable-foreground border-risk-stable/25",
  ARCHIVED: "bg-slate-100 text-slate-600 border-slate-200",
};

const stateIcons: Record<string, ElementType> = {
  DETECTED: FileSearch,
  CLASSIFIED: Tag,
  ESCALATED: Flag,
  ASSIGNED: UserCheck,
  IN_PROGRESS: ClipboardCheck,
  MITIGATED: ShieldCheck,
  RESOLVED: CheckCircle2,
  ARCHIVED: Archive,
};

function formatTimestamp(ts: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return ts.slice(0, 16).replace("T", " ");
  }
}

export default function WorkflowTimeline({ incident }: WorkflowTimelineProps) {
  return (
    <div className="rounded-lg border border-border bg-white p-4 shadow-sm">
      <div className="text-xs font-display font-semibold text-muted-foreground uppercase tracking-wider mb-3">
        Incident Timeline / {incident.audit_trail_id}
      </div>

      <div className="relative mt-2">
        <div className="absolute left-4 top-2 bottom-2 w-[2px] bg-border rounded-full" />

        <div className="space-y-4">
          {incident.timeline.map((event, index) => {
            const stateClass = stateStyles[event.state] || stateStyles.DETECTED;
            const Icon = stateIcons[event.state] || FileSearch;
            const isLast = index === incident.timeline.length - 1;
            const isEscalated = event.state === "ESCALATED";

            return (
              <motion.div
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: index * 0.1 }}
                key={`${event.state}-${event.timestamp}`}
                className="relative flex gap-4 pl-10 group"
              >
                <div className={`absolute left-0 w-8 h-8 rounded-full border flex items-center justify-center ${stateClass} z-10 bg-white shadow-sm ${isEscalated ? 'ring-4 ring-risk-high/20 animate-pulse' : ''} group-hover:scale-110 transition-transform duration-300`}>
                  <Icon className={`h-4 w-4 ${isEscalated ? 'animate-bounce' : ''}`} />
                </div>

                <div className={`flex-1 rounded-xl px-4 py-3 border shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${isLast ? stateClass : "bg-white border-border hover:border-primary/30"}`}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className={`text-[11px] font-display font-bold uppercase tracking-widest ${isEscalated ? 'text-risk-high' : ''}`}>
                      {event.state.replace(/_/g, " ")}
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0 bg-secondary/50 px-2 py-0.5 rounded-md font-medium">
                      {formatTimestamp(event.timestamp)}
                    </span>
                  </div>
                  <div className={`text-xs font-body leading-relaxed ${isLast ? '' : 'text-foreground/80'}`}>
                    {event.note}
                  </div>
                  <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/40">
                    <div className="h-5 w-5 rounded-full bg-secondary flex items-center justify-center border border-border/50">
                      <UserCheck className="h-3 w-3 text-muted-foreground" />
                    </div>
                    <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                      {event.actor}
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
