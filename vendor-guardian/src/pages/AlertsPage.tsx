import { useState } from "react";
import { Bell, Clock, History, Filter, Loader2, ExternalLink, UserCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { type RiskBand } from "@/data/types";
import { useAlert, useAlerts, useUpdateAlertStatus } from "@/hooks/api/useAlerts";
import { RiskBadge } from "@/components/RiskBadge";
import { AlertTimeline } from "@/components/D3AlertTimeline";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";

function AlertDetailSheet({ alertId, open, onOpenChange }: { alertId: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { data: alert, isLoading } = useAlert(alertId);
  const updateStatus = useUpdateAlertStatus();
  const [assignedTo, setAssignedTo] = useState("");

  const runStatus = (status: "acknowledged" | "assigned" | "resolved" | "dismissed") => {
    if (!alertId) return;
    updateStatus.mutate({
      id: alertId,
      status,
      assignedTo: status === "assigned" ? assignedTo || "Risk analyst" : undefined,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto bg-white sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Alert detail</SheetTitle>
          <SheetDescription>Review and triage the selected backend alert.</SheetDescription>
        </SheetHeader>
        {isLoading && (
          <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading alert...
          </div>
        )}
        {alert && (
          <div className="mt-6 space-y-5">
            <div className="rounded-lg border border-border bg-muted/20 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-foreground">{alert.title}</h3>
                  <p className="mt-1 text-sm font-medium text-primary">{alert.vendorName}</p>
                </div>
                <RiskBadge band={alert.severity} size="md" />
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{alert.description ?? "No description provided."}</p>
              <div className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                <span>Dimension: <strong className="text-foreground">{alert.dimension ?? "Uncategorized"}</strong></span>
                <span>Status: <strong className="text-foreground">{alert.status}</strong></span>
                <span>Assigned: <strong className="text-foreground">{alert.assignedTo ?? "Unassigned"}</strong></span>
                <span>Created: <strong className="text-foreground">{new Date(alert.timestamp).toLocaleString("en-IN")}</strong></span>
              </div>
            </div>

            <div className="rounded-lg border border-border p-4">
              <label className="mb-2 block text-xs font-semibold text-muted-foreground">Assign to</label>
              <div className="flex gap-2">
                <Input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="CISO / Risk analyst" />
                <button
                  onClick={() => runStatus("assigned")}
                  disabled={updateStatus.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  <UserCheck className="h-4 w-4" />
                  Assign
                </button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ["acknowledged", "Acknowledge"],
                ["resolved", "Resolve"],
                ["dismissed", "Dismiss"],
              ].map(([status, label]) => (
                <button
                  key={status}
                  onClick={() => runStatus(status as "acknowledged" | "resolved" | "dismissed")}
                  disabled={updateStatus.isPending}
                  className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60"
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => navigate(`/vendors/${alert.vendorId}`)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10"
              >
                <ExternalLink className="h-4 w-4" />
                Open vendor
              </button>
            </div>

            {updateStatus.isError && (
              <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Alert update failed. Try again after checking backend connectivity.</p>
            )}
            {updateStatus.isSuccess && (
              <p className="rounded-lg bg-risk-stable/10 px-3 py-2 text-xs text-risk-stable">Alert status updated.</p>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function AlertsPage() {
  const navigate = useNavigate();
  const [filterSeverity, setFilterSeverity] = useState<RiskBand | "all">("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);

  const { data: alerts = [], isLoading, isError } = useAlerts();

  const filtered = alerts.filter((a) => {
    if (filterSeverity !== "all" && a.severity !== filterSeverity) return false;
    if (filterStatus !== "all" && a.status !== filterStatus) return false;
    return true;
  });

  const newCount = alerts.filter((a) => a.status === "new").length;

  return (
    <PageTransition className="space-y-6 p-5 lg:p-8 max-w-[1600px] mx-auto">
      <AlertDetailSheet alertId={selectedAlertId} open={!!selectedAlertId} onOpenChange={(open) => !open && setSelectedAlertId(null)} />
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-risk-high/20 to-risk-high/5 flex items-center justify-center border border-risk-high/20 shadow-inner">
            <Bell className="h-5 w-5 text-risk-high drop-shadow-sm" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Alert Feed</h1>
            <p className="text-xs text-muted-foreground font-body">Real-time enterprise SOC monitoring</p>
          </div>
        </div>
        {newCount > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-risk-critical-foreground/10 px-3 py-1.5 border border-risk-critical-foreground/20 animate-pulse shadow-[0_0_10px_rgba(220,38,38,0.1)]">
            <div className="w-2 h-2 rounded-full bg-risk-critical-foreground" />
            <span className="font-mono text-xs text-risk-critical-foreground font-bold tracking-widest uppercase">
              {newCount} New Alert{newCount !== 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Timeline */}
      <StaggerItem>
        <Card className="border-border/40 glass-card rounded-lg">
          <CardHeader className="pb-3 pt-6 px-6">
            <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
              <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
                <History className="h-4 w-4 text-primary" />
              </div>
              Alert History Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <AlertTimeline alerts={alerts} />
          </CardContent>
        </Card>
      </StaggerItem>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center glass-card rounded-lg p-4">
        <Filter className="h-3.5 w-3.5 text-muted-foreground mr-1" />
        {(["all", "critical", "high", "watch", "stable"] as const).map((s) => (
          <button key={s} onClick={() => setFilterSeverity(s)} className={`rounded-xl px-3.5 py-2 text-[11px] font-display font-semibold transition-all duration-200 ${filterSeverity === s ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "bg-secondary/40 text-secondary-foreground hover:bg-secondary/60"}`}>
            {s === "all" ? "All Severity" : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span className="mx-1.5 h-5 border-l border-border/40" />
        {["all", "new", "acknowledged", "assigned", "resolved"].map((s) => (
          <button key={s} onClick={() => setFilterStatus(s)} className={`rounded-xl px-3.5 py-2 text-[11px] font-display font-semibold transition-all duration-200 ${filterStatus === s ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "bg-secondary/40 text-secondary-foreground hover:bg-secondary/60"}`}>
            {s === "all" ? "All Status" : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* Alert List */}
      {isLoading && (
        <Card className="border-border/40 glass-card rounded-lg">
          <CardContent className="p-6 text-sm text-muted-foreground font-body">Loading alerts from the API...</CardContent>
        </Card>
      )}

      {isError && (
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-6 text-sm text-risk-high font-display font-bold">Unable to load alerts from the backend.</CardContent>
        </Card>
      )}

      <StaggerContainer className="space-y-3 mt-4">
        {filtered.map((alert) => {
          const isCritical = alert.severity === 'critical';
          const isNew = alert.status === 'new';

          return (
            <StaggerItem key={alert.id}>
              <Card
                className={`border glass-interactive cursor-pointer rounded-xl group transition-all duration-300 hover:-translate-y-1 hover:shadow-xl relative overflow-hidden
                  ${isCritical ? 'border-risk-critical-foreground/40 bg-risk-critical-foreground/5 shadow-[0_4px_20px_rgba(220,38,38,0.08)]' : 'border-border/40 hover:border-primary/30'}
                `}
                onClick={() => setSelectedAlertId(alert.id)}
              >
                {/* Subtle critical glow */}
                {isCritical && (
                  <div className="absolute top-0 right-0 w-48 h-48 bg-risk-critical-foreground/10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" />
                )}

                <CardContent className="flex items-start gap-4 p-5 relative z-10">
                  <div className="mt-0.5 relative">
                    <RiskBadge band={alert.severity} size="md" />
                    {isCritical && isNew && (
                      <span className="absolute -top-1 -right-1 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-risk-critical-foreground opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-risk-critical-foreground border-2 border-white"></span>
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 mb-1">
                      <div>
                        <h3 className="text-[15px] font-display font-bold text-foreground group-hover:text-primary transition-colors">{alert.title}</h3>
                        <p className="text-xs text-primary font-display font-semibold tracking-wide uppercase mt-0.5">{alert.vendorName}</p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/vendors/${alert.vendorId}`);
                        }}
                        className="flex items-center gap-1.5 text-[10px] text-muted-foreground flex-shrink-0 font-mono hover:text-primary bg-secondary/30 px-2 py-1 rounded-md"
                      >
                        <Clock className="h-3 w-3" />
                        {new Date(alert.timestamp).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </button>
                    </div>
                    <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed font-body max-w-4xl">{alert.description ?? "No description provided."}</p>
                    <div className="mt-4 pt-4 border-t border-border/40 flex items-center gap-3 text-[10px] flex-wrap font-mono uppercase tracking-widest">
                      <span className="flex items-center gap-1.5 rounded-md bg-secondary/50 px-2.5 py-1 text-secondary-foreground font-bold">
                        <Filter className="h-3 w-3" /> {alert.dimension ?? "Uncategorized"}
                      </span>
                      <span className={`rounded-md px-2.5 py-1 font-bold flex items-center gap-1.5
                        ${isNew ? (isCritical ? "bg-risk-critical-foreground/10 text-risk-critical-foreground border border-risk-critical-foreground/20" : "bg-risk-high/10 text-risk-high border border-risk-high/20")
                                : alert.status === "acknowledged" ? "bg-risk-watch/10 text-risk-watch border border-risk-watch/20"
                                : "bg-primary/10 text-primary border border-primary/20"}
                      `}>
                        {alert.status === "new" ? "● NEW" : alert.status}
                      </span>
                      {alert.assignedTo && (
                        <span className="flex items-center gap-1.5 text-muted-foreground bg-background px-2.5 py-1 rounded-md border border-border/50">
                          <UserCheck className="h-3 w-3" /> {alert.assignedTo}
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>
    </PageTransition>
  );
}
