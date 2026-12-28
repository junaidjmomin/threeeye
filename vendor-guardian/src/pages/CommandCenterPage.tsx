import React from "react";
import {
  AlertTriangle,
  Bell,
  Briefcase,
  CheckCircle2,
  Circle,
  CircleAlert,
  Eye,
  FlaskConical,
  Loader2,
  Play,
  Radio,
  ScrollText,
  ShieldCheck,
  Timer,
  UserRound,
  X,
} from "lucide-react";
import { useIncidents, useTransitionIncident, useTriggerScenario, useSimulationScenarios } from "@/hooks/api/useRecommendations";
import { useRecentAuditEvents } from "@/hooks/api/useAuditTrail";
import { useSignalFeed } from "@/hooks/api/useSignals";
import AIReasoningCard from "@/components/AIReasoningCard";
import WorkflowTimeline from "@/components/WorkflowTimeline";
import SignalHistoryPanel from "@/components/SignalHistoryPanel";
import AuditTrailPanel from "@/components/AuditTrailPanel";
import IncidentBanner from "@/components/IncidentBanner";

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

const riskMeta: Record<string, { Icon: React.ElementType; className: string; dot: string }> = {
  critical: { Icon: CircleAlert, className: "text-risk-high", dot: "bg-risk-high" },
  high: { Icon: AlertTriangle, className: "text-orange-600", dot: "bg-orange-500" },
  watch: { Icon: Circle, className: "text-risk-watch-foreground", dot: "bg-risk-watch" },
  stable: { Icon: CheckCircle2, className: "text-risk-stable-foreground", dot: "bg-risk-stable" },
};

const tabConfig = {
  incidents: { label: "Incidents", Icon: Bell },
  signals: { label: "Signals", Icon: Radio },
  audit: { label: "Audit", Icon: ScrollText },
} as const;

export default function CommandCenterPage() {
  const [selectedIncidentId, setSelectedIncidentId] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<"incidents" | "signals" | "audit">("incidents");
  const [simulatingId, setSimulatingId] = React.useState<string | null>(null);
  const [injectedId, setInjectedId] = React.useState<string | null>(null);
  const [transitionForm, setTransitionForm] = React.useState({
    new_state: "IN_PROGRESS",
    actor: "risk-analyst",
    note: "",
  });

  const { data: incidents = [], isLoading: incidentsLoading } = useIncidents(100);
  const { data: auditEvents = [], isLoading: auditLoading } = useRecentAuditEvents(100);
  const { data: signals = [], isLoading: signalsLoading } = useSignalFeed(50);
  const { data: scenarios = [] } = useSimulationScenarios();
  const triggerScenario = useTriggerScenario();
  const transitionIncident = useTransitionIncident();

  const selectedIncident = incidents.find((incident) => incident.id === selectedIncidentId) ?? null;

  const activeIncidents = incidents.filter((incident) =>
    ["DETECTED", "CLASSIFIED", "ESCALATED", "ASSIGNED", "IN_PROGRESS"].includes(incident.state)
  );
  const criticalCount = incidents.filter((incident) => incident.risk_band === "critical").length;
  const certInActive = incidents.filter((incident) => incident.recommendation?.regulatory_clock_started).length;

  const kpis = [
    {
      label: "Active Incidents",
      value: activeIncidents.length,
      Icon: AlertTriangle,
      className: "border-orange-200 bg-orange-50 text-orange-700",
    },
    {
      label: "Critical Risk",
      value: criticalCount,
      Icon: CircleAlert,
      className: "border-risk-high/25 bg-risk-high/10 text-risk-high",
    },
    {
      label: "CERT-In Clocks",
      value: certInActive,
      Icon: Timer,
      className: "border-risk-high/25 bg-risk-high/10 text-risk-high",
    },
    {
      label: "Signals Processed",
      value: signals.length,
      Icon: Radio,
      className: "border-primary/20 bg-primary/5 text-primary",
    },
  ];

  const handleSimulate = async (scenarioId: string) => {
    setSimulatingId(scenarioId);
    try {
      const result = await triggerScenario.mutateAsync(scenarioId);
      if (result?.id && !result?.skipped) {
        setSelectedIncidentId(result.id);
        setActiveTab("incidents");
        setInjectedId(result.id);
        setTimeout(() => setInjectedId(null), 3000);
      }
    } finally {
      setSimulatingId(null);
    }
  };

  const handleTransition = async () => {
    if (!selectedIncidentId) return;
    await transitionIncident.mutateAsync({
      incident_id: selectedIncidentId,
      new_state: transitionForm.new_state,
      actor: transitionForm.actor,
      note: transitionForm.note,
    });
    setTransitionForm((prev) => ({ ...prev, note: "" }));
  };

  return (
    <div className="min-h-full p-5 lg:p-8 max-w-[1800px] mx-auto space-y-6">
      <div className="rounded-lg border border-border bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center">
            <Eye className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-extrabold tracking-tight text-foreground">Risk Command Center</h1>
            <p className="text-sm text-muted-foreground">
              AI-powered incident orchestration / Detect / Recommend / Assign / Audit
            </p>
          </div>
        </div>
      </div>

      <IncidentBanner
        incidents={incidents}
        onViewIncident={(incident) => setSelectedIncidentId(incident.id)}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map(({ label, value, Icon, className }) => (
          <div key={label} className={`rounded-lg border px-4 py-3 ${className}`}>
            <div className="flex items-center gap-3">
              <Icon className="h-5 w-5" />
              <div>
                <div className="text-2xl font-mono font-bold">{value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-1 space-y-4">
          <div className="rounded-lg border border-cyan-200 bg-cyan-50/70 p-4">
            <div className="text-xs font-display font-semibold text-cyan-700 uppercase tracking-wider mb-3 flex items-center gap-2">
              <FlaskConical className="h-3.5 w-3.5" />
              <span>Simulate Incident</span>
            </div>
            <div className="space-y-2">
              {scenarios.length === 0 && (
                <div className="rounded-lg border border-dashed border-cyan-200 bg-white/70 px-3 py-3 text-xs text-cyan-800">
                  Simulation scenarios will appear here when the backend is connected.
                </div>
              )}
              {scenarios.slice(0, 6).map((scenario: any) => {
                const meta = riskMeta[scenario.risk_band] || riskMeta.watch;
                const RiskIcon = meta.Icon;
                const isRunning = simulatingId === scenario.scenario_id;

                return (
                  <button
                    key={scenario.scenario_id}
                    onClick={() => handleSimulate(scenario.scenario_id)}
                    disabled={isRunning}
                    className="w-full text-left px-3 py-2 rounded-lg bg-white hover:bg-cyan-50 border border-cyan-100 hover:border-cyan-300 transition-all group disabled:opacity-70"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {scenario.label}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {signalTypeLabels[scenario.signal_type] || scenario.signal_type}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <RiskIcon className={`h-3.5 w-3.5 ${meta.className}`} />
                        {isRunning ? (
                          <span className="inline-flex items-center gap-1 text-xs text-cyan-700">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Injecting
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground group-hover:text-cyan-700 transition-colors">
                            <Play className="h-3 w-3" />
                            Run
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 rounded-lg overflow-hidden border border-border bg-white shadow-sm">
            {(["incidents", "signals", "audit"] as const).map((tab) => {
              const { label, Icon } = tabConfig[tab];
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-white text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {activeTab === "incidents" && (
            <div className="space-y-2">
              {incidentsLoading && (
                <div className="rounded-lg border border-border bg-white px-3 py-3 text-xs text-muted-foreground animate-pulse">
                  Loading incidents...
                </div>
              )}
              {incidents.slice(0, 20).map((incident) => {
                const stateClass = stateStyles[incident.state] || stateStyles.DETECTED;
                const isSelected = selectedIncidentId === incident.id;
                const meta = riskMeta[incident.risk_band] || riskMeta.watch;
                const RiskIcon = meta.Icon;

                return (
                  <button
                    key={incident.id}
                    onClick={() => setSelectedIncidentId(isSelected ? null : incident.id)}
                    className={`w-full text-left px-3 py-3 rounded-lg border transition-all ${
                      injectedId === incident.id
                        ? "border-cyan-300 bg-cyan-50 animate-pulse"
                        : isSelected
                        ? "border-primary/40 bg-primary/5 shadow-sm"
                        : "border-border bg-white hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <RiskIcon className={`h-3.5 w-3.5 ${meta.className}`} />
                          <span className="text-xs font-semibold text-foreground truncate">
                            {incident.vendor_name}
                          </span>
                          {injectedId === incident.id && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-100 text-cyan-700 border border-cyan-200 font-bold">
                              NEW
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 truncate">
                          {signalTypeLabels[incident.signal_type] || incident.signal_type}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                          {incident.audit_trail_id}
                        </div>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full border shrink-0 font-bold ${stateClass}`}>
                        {incident.state.replace(/_/g, " ")}
                      </span>
                    </div>
                    {incident.recommendation?.regulatory_clock_started && (
                      <div className="flex items-center gap-1 mt-2">
                        <Timer className="h-3 w-3 text-risk-high animate-pulse" />
                        <span className="text-xs text-risk-high">CERT-In Clock Active</span>
                      </div>
                    )}
                  </button>
                );
              })}
              {incidents.length === 0 && !incidentsLoading && (
                <div className="rounded-lg border border-dashed border-border bg-white py-8 text-center">
                  <ShieldCheck className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
                  <div className="text-sm text-muted-foreground">No incidents yet</div>
                  <div className="text-xs text-muted-foreground/80 mt-1">
                    Run a simulation above to inject demo incidents
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "signals" && (
            <SignalHistoryPanel signals={signals} loading={signalsLoading} />
          )}

          {activeTab === "audit" && (
            <AuditTrailPanel events={auditEvents} loading={auditLoading} title="Recent Events" />
          )}
        </div>

        <div className="xl:col-span-2 space-y-4">
          {selectedIncident ? (
            <>
              <div className="rounded-lg border border-border bg-white px-5 py-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(() => {
                        const meta = riskMeta[selectedIncident.risk_band] || riskMeta.watch;
                        const RiskIcon = meta.Icon;
                        return <RiskIcon className={`h-5 w-5 ${meta.className}`} />;
                      })()}
                      <h2 className="text-lg font-display font-bold text-foreground">
                        {selectedIncident.vendor_name}
                      </h2>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${stateStyles[selectedIncident.state] || stateStyles.DETECTED}`}>
                        {selectedIncident.state.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">
                      {signalTypeLabels[selectedIncident.signal_type] || selectedIncident.signal_type} / Severity {selectedIncident.severity}/10 / {selectedIncident.audit_trail_id}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedIncidentId(null)}
                    className="rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label="Close incident detail"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-sm text-foreground/75 mt-3 leading-relaxed border-t border-border pt-3">
                  {selectedIncident.summary}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <div className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-muted border border-border">
                    <UserRound className="h-3 w-3 text-muted-foreground" />
                    {selectedIncident.assigned_to}
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-muted border border-border">
                    <Briefcase className="h-3 w-3 text-muted-foreground" />
                    {selectedIncident.assigned_role}
                  </div>
                  {selectedIncident.regulatory_flag && (
                    <div className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-risk-high/10 border border-risk-high/20 text-risk-high">
                      <ShieldCheck className="h-3 w-3" />
                      {selectedIncident.regulatory_flag}
                    </div>
                  )}
                </div>
                <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3">
                  <div className="mb-2 text-xs font-display font-bold uppercase tracking-wider text-muted-foreground">
                    Transition incident
                  </div>
                  <div className="grid gap-2 md:grid-cols-[1fr_1fr_2fr_auto]">
                    <select
                      value={transitionForm.new_state}
                      onChange={(e) => setTransitionForm((prev) => ({ ...prev, new_state: e.target.value }))}
                      className="h-9 rounded-md border border-input bg-white px-3 text-xs"
                    >
                      {["DETECTED", "CLASSIFIED", "ESCALATED", "ASSIGNED", "IN_PROGRESS", "MITIGATED", "RESOLVED", "ARCHIVED"].map((state) => (
                        <option key={state} value={state}>{state.replace(/_/g, " ")}</option>
                      ))}
                    </select>
                    <input
                      value={transitionForm.actor}
                      onChange={(e) => setTransitionForm((prev) => ({ ...prev, actor: e.target.value }))}
                      className="h-9 rounded-md border border-input bg-white px-3 text-xs"
                      placeholder="Actor"
                    />
                    <input
                      value={transitionForm.note}
                      onChange={(e) => setTransitionForm((prev) => ({ ...prev, note: e.target.value }))}
                      className="h-9 rounded-md border border-input bg-white px-3 text-xs"
                      placeholder="Transition note"
                    />
                    <button
                      onClick={handleTransition}
                      disabled={transitionIncident.isPending}
                      className="rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-60"
                    >
                      {transitionIncident.isPending ? "Saving..." : "Save"}
                    </button>
                  </div>
                  {transitionIncident.isError && <p className="mt-2 text-xs text-risk-high">Transition failed.</p>}
                  {transitionIncident.isSuccess && <p className="mt-2 text-xs text-risk-stable">Incident transitioned.</p>}
                </div>
              </div>

              {selectedIncident.recommendation && (
                <AIReasoningCard
                  recommendation={selectedIncident.recommendation}
                  signalType={selectedIncident.signal_type}
                  dimension={selectedIncident.dimension}
                  severity={selectedIncident.severity}
                />
              )}

              <WorkflowTimeline incident={selectedIncident} />
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-white flex flex-col items-center justify-center py-20 text-center shadow-sm">
              <Eye className="mb-4 h-10 w-10 text-muted-foreground" />
              <div className="text-lg font-display font-semibold text-foreground">
                Select an incident
              </div>
              <div className="text-sm text-muted-foreground mt-2 max-w-sm">
                Click any incident to view the AI recommendation, regulatory analysis, and incident timeline.
              </div>
              <div className="mt-6 text-sm text-muted-foreground/80">
                Or simulate a new incident from the left panel.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
