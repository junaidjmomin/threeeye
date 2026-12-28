import React from "react";
import {
  Brain,
  ChevronDown,
  ChevronUp,
  Clock3,
  Landmark,
  LockKeyhole,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";
import type { Recommendation } from "@/hooks/api/useRecommendations";

interface AIReasoningCardProps {
  recommendation: Recommendation;
  signalType: string;
  dimension: string;
  severity: number;
  collapsed?: boolean;
}

const urgencyClasses: Record<string, string> = {
  IMMEDIATE: "text-risk-high bg-risk-high/10 border-risk-high/25",
  WITHIN_6H: "text-risk-high bg-risk-high/10 border-risk-high/25",
  WITHIN_24H: "text-risk-watch bg-risk-watch/10 border-risk-watch/25",
  WITHIN_7D: "text-primary bg-primary/10 border-primary/20",
};

const escalationIcons: Record<string, React.ElementType> = {
  "CISO Queue": LockKeyhole,
  "Compliance Officer": Landmark,
  "Chief Risk Officer": Target,
  DPO: ShieldCheck,
  "Vendor Risk Team": Users,
  Board: Landmark,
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
  UNKNOWN: "Unknown",
};

const regulatoryCards = [
  {
    key: "cert_in_narrative" as const,
    label: "CERT-In",
    Icon: ShieldCheck,
    className: "bg-risk-high/5 border-risk-high/20 text-risk-high",
  },
  {
    key: "dpdp_impact" as const,
    label: "DPDP Act 2023",
    Icon: LockKeyhole,
    className: "bg-risk-watch/10 border-risk-watch/25 text-risk-watch-foreground",
  },
  {
    key: "rbi_exposure" as const,
    label: "RBI",
    Icon: Landmark,
    className: "bg-primary/5 border-primary/20 text-primary",
  },
];

export default function AIReasoningCard({
  recommendation,
  signalType,
  dimension,
  severity,
  collapsed = false,
}: AIReasoningCardProps) {
  const [isExpanded, setIsExpanded] = React.useState(!collapsed);
  const urgencyClass = urgencyClasses[recommendation.urgency] || urgencyClasses.WITHIN_24H;
  const EscalationIcon = escalationIcons[recommendation.escalation_target] || Target;
  const ToggleIcon = isExpanded ? ChevronUp : ChevronDown;

  return (
    <div className={`rounded-xl border transition-all duration-300 ${isExpanded ? 'border-primary/30 shadow-[0_4px_20px_rgba(37,99,235,0.05)] bg-white/95 backdrop-blur-sm' : 'border-border/60 shadow-sm bg-white hover:border-primary/20'} overflow-hidden`}>
      <button
        type="button"
        className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-all ${isExpanded ? 'bg-primary/5' : 'hover:bg-muted/30'}`}
        onClick={() => setIsExpanded((value) => !value)}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center shadow-inner shrink-0">
            <Brain className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-display font-bold text-foreground">
              AI Analysis & Recommendation
            </div>
            <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-2 mt-1">
              <span className="uppercase tracking-widest text-foreground/70">{signalTypeLabels[signalType] || signalType}</span>
              <span className="w-1 h-1 rounded-full bg-border" />
              <span className="text-primary font-bold bg-primary/10 px-1.5 py-0.5 rounded uppercase">{Math.round(recommendation.confidence * 100)}% Confidence</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border uppercase tracking-widest ${urgencyClass}`}>
            {recommendation.urgency.replace(/_/g, " ")}
          </span>
          <ToggleIcon className="h-4 w-4 text-muted-foreground" />
        </div>
      </button>

      {isExpanded && (
        <div className="px-5 pb-5 space-y-5 border-t border-primary/10 pt-5">
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-primary/5 border border-primary/20">
              <EscalationIcon className="h-3 w-3 text-primary" />
              <span className="text-[11px] font-display font-bold uppercase tracking-wider text-primary">
                Escalate: {recommendation.escalation_target}
              </span>
            </div>
            {recommendation.regulatory_clock_started && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-risk-high/10 border border-risk-high/25 animate-pulse">
                <Clock3 className="h-3 w-3 text-risk-high" />
                <span className="text-[11px] font-display font-bold uppercase tracking-wider text-risk-high">
                  CERT-In Clock Active
                </span>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted border border-border/50">
              <Clock3 className="h-3 w-3 text-muted-foreground" />
              <span className="text-[11px] font-display font-bold uppercase tracking-wider text-muted-foreground">
                SLA: {recommendation.sla_hours}h
              </span>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-1.5">
              <Brain className="h-3 w-3" /> Synthesis & Reasoning
            </div>
            <p className="text-[13px] text-foreground/90 leading-relaxed font-body bg-muted/40 p-4 rounded-xl border border-border/50 shadow-inner">
              {recommendation.reasoning}
            </p>
          </div>

          <div>
            <div className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-1.5">
              <Target className="h-3 w-3" /> Recommended Actions
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {recommendation.mitigation_steps.map((step, index) => (
                <div key={step} className="flex gap-3 text-[13px] text-foreground bg-white border border-border/60 shadow-sm p-3.5 rounded-xl hover:border-primary/40 transition-colors group">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[10px] font-bold text-primary border border-primary/20 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    {index + 1}
                  </span>
                  <span className="leading-snug font-body font-medium">{step}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            {regulatoryCards.map(({ key, label, Icon, className }) => (
              <div key={label} className={`rounded-xl p-4 border relative overflow-hidden ${className}`}>
                <Icon className="absolute -right-2 -bottom-2 h-12 w-12 opacity-10" />
                <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest mb-2">
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </div>
                <p className="text-[12px] font-medium leading-relaxed opacity-90">
                  {recommendation[key]}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
