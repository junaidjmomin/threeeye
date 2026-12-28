import { useEffect, useState, type FormEvent } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, AlertTriangle, Calendar, Shield, Share2, Clock, Edit3, Loader2, RefreshCw, Activity, Radio, ScrollText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { dimensionLabels } from "@/data/types";
import { useAnalyzeVendorLive, useRescore, useUpdateVendor, useVendor, useVendorHistory } from "@/hooks/api/useVendors";
import { useAlerts } from "@/hooks/api/useAlerts";
import { useWorkflows } from "@/hooks/api/useWorkflows";
import { useVendorSignals } from "@/hooks/api/useSignals";
import { useVendorAuditTrail } from "@/hooks/api/useAuditTrail";
import { useVendorRecommendations } from "@/hooks/api/useRecommendations";
import { RiskBadge } from "@/components/RiskBadge";
import { ScoreGauge } from "@/components/ScoreGauge";
import { CertInClock } from "@/components/CertInClock";
import { FourthPartyGraph } from "@/components/D3FourthPartyGraph";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, PolarRadiusAxis } from "recharts";
import { chartTheme } from "@/lib/chartTheme";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function EditVendorDialog({ vendor, open, onOpenChange }: { vendor: any; open: boolean; onOpenChange: (open: boolean) => void }) {
  const updateVendor = useUpdateVendor(vendor?.id ?? "");
  const [form, setForm] = useState({
    name: "",
    category: "",
    tier: "standard",
    contract_expiry: "",
  });

  useEffect(() => {
    if (!vendor) return;
    setForm({
      name: vendor.name ?? "",
      category: vendor.category ?? "",
      tier: vendor.tier ?? "standard",
      contract_expiry: vendor.contractExpiry ?? "",
    });
  }, [vendor, open]);

  const setValue = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    updateVendor.mutate(
      {
        name: form.name.trim(),
        category: form.category.trim(),
        tier: form.tier,
        contract_expiry: form.contract_expiry || null,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-lg bg-white">
        <DialogHeader>
          <DialogTitle>Edit vendor</DialogTitle>
          <DialogDescription>Update the monitored vendor record without changing backend contracts.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Vendor name</label>
            <Input value={form.name} onChange={(e) => setValue("name", e.target.value)} required />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
            <Input value={form.category} onChange={(e) => setValue("category", e.target.value)} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Tier</label>
              <select
                value={form.tier}
                onChange={(e) => setValue("tier", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="standard">Standard</option>
                <option value="significant">Significant</option>
                <option value="material">Material</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Contract expiry</label>
              <Input type="date" value={form.contract_expiry} onChange={(e) => setValue("contract_expiry", e.target.value)} />
            </div>
          </div>
          {updateVendor.isError && (
            <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Unable to update vendor.</p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted">
              Cancel
            </button>
            <button type="submit" disabled={updateVendor.isPending} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {updateVendor.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save changes
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function VendorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null);

  const { data: vendor, isLoading, isError } = useVendor(id ?? "");
  const { data: apiAlerts = [] } = useAlerts({ vendor_id: id });
  const { data: apiWorkflows = [] } = useWorkflows();
  const { data: history = [] } = useVendorHistory(id ?? "");
  const { data: signals = [] } = useVendorSignals(id ?? "", 20);
  const { data: auditEvents = [] } = useVendorAuditTrail(id ?? "", 20);
  const { data: incidents = [] } = useVendorRecommendations(id ?? "");
  const rescore = useRescore(id ?? "");
  const analyze = useAnalyzeVendorLive(id ?? "");

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-sm text-muted-foreground font-body">Loading vendor from the API...</p>
      </div>
    );
  }

  if (isError || !vendor) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="text-center">
          <p className="font-display text-lg font-bold text-foreground">Vendor not found in backend data</p>
          <button onClick={() => navigate("/vendors")} className="mt-4 text-sm text-primary hover:underline font-display">← Back to Registry</button>
        </div>
      </div>
    );
  }

  const vendorAlerts = apiAlerts.filter((a) => a.vendorId === vendor.id);
  const vendorWorkflows = apiWorkflows.filter((w) => w.vendorId === vendor.id);

  const radarData = Object.entries(vendor.dimensions).map(([key, value]) => ({
    dimension: dimensionLabels[key]?.split(" ").slice(0, 2).join(" ") || key,
    score: value,
    fullMark: 100,
  }));

  return (
    <PageTransition className="space-y-5 p-5 lg:p-7 max-w-[1600px] mx-auto">
      <EditVendorDialog vendor={vendor} open={editOpen} onOpenChange={setEditOpen} />
      {/* Back */}
      <button onClick={() => navigate("/vendors")} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors font-body group">
        <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-1 transition-transform" /> Back to Registry
      </button>

      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-foreground">{vendor.name}</h1>
            <RiskBadge band={vendor.riskBand} size="md" />
          </div>
          <p className="mt-2 text-sm text-muted-foreground font-body">{vendor.category} • <span className="capitalize font-display font-medium text-foreground/80">{vendor.tier}</span> outsourcing</p>
          <div className="mt-3 flex items-center gap-6 text-xs text-muted-foreground font-body">
            <span className="flex items-center gap-1.5"><Calendar className="h-3 w-3 text-primary/50" /> Contract: {vendor.contractExpiry ?? "Not set"}</span>
            <span className="flex items-center gap-1.5"><Clock className="h-3 w-3 text-primary/50" /> Assessed: {vendor.lastAssessed ?? "Not assessed"}</span>
          </div>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <ScoreGauge score={vendor.compositeScore} previousScore={vendor.previousScore ?? undefined} size="lg" />
          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={() => setEditOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-2 text-xs font-display font-semibold text-muted-foreground hover:text-foreground hover:border-primary/30">
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              onClick={() => rescore.mutate()}
              disabled={rescore.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-display font-semibold text-primary hover:bg-primary/10 disabled:opacity-60"
            >
              {rescore.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Rescore
            </button>
            <button
              onClick={() => analyze.mutate(undefined, { onSuccess: setAnalysisResult })}
              disabled={analyze.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-risk-high px-3 py-2 text-xs font-display font-semibold text-white hover:bg-risk-high/90 disabled:opacity-60"
            >
              {analyze.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Live analyze
            </button>
          </div>
        </div>
      </div>

      {(rescore.isSuccess || analysisResult || rescore.isError || analyze.isError) && (
        <StaggerItem>
          <Card className="rounded-lg border-border/40 glass-card">
            <CardContent className="p-4 text-xs">
              {rescore.isSuccess && <p className="font-display font-semibold text-primary">Rescore queued successfully.</p>}
              {analysisResult && (
                <div className="mt-1 space-y-1 text-muted-foreground">
                  <p className="font-display font-semibold text-foreground">Live analysis completed</p>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-muted p-3 text-[10px]">{JSON.stringify(analysisResult, null, 2)}</pre>
                </div>
              )}
              {(rescore.isError || analyze.isError) && <p className="font-display font-semibold text-risk-high">Vendor action failed. Check backend availability and credentials.</p>}
            </CardContent>
          </Card>
        </StaggerItem>
      )}

      {/* CERT-In */}
      {vendor.certInClock?.active && (
        <StaggerItem>
          <CertInClock vendorName={vendor.name} remaining={vendor.certInClock.remaining} />
        </StaggerItem>
      )}

      {/* Radar + Dimension Scores */}
      <StaggerContainer className="grid gap-5 lg:grid-cols-2">
        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
                <div className="h-8 w-8 rounded-xl bg-primary/8 border border-primary/8 flex items-center justify-center">
                  <Shield className="h-4 w-4 text-primary" />
                </div>
                9-Dimension Risk Profile
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              <ResponsiveContainer width="100%" height={300}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke={chartTheme.grid} />
                  <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 9, fill: chartTheme.mutedText }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 8, fill: chartTheme.mutedText }} />
                  <Radar name="Score" dataKey="score" stroke={chartTheme.primary} fill={chartTheme.primary} fillOpacity={0.12} strokeWidth={2.5} />
                </RadarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="text-sm font-display font-bold tracking-tight">Dimension Scores</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 px-6 pb-6">
              {Object.entries(vendor.dimensions).map(([key, value]) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground font-body">{dimensionLabels[key]}</span>
                    <span className={`font-mono text-xs font-bold ${value <= 24 ? "text-risk-critical" : value <= 49 ? "text-risk-high" : value <= 74 ? "text-risk-watch" : "text-risk-stable"}`}>
                      {value}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-secondary/30 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${value}%`,
                        backgroundColor: value <= 24 ? "hsl(var(--risk-critical))" : value <= 49 ? "hsl(var(--risk-high))" : value <= 74 ? "hsl(var(--risk-watch))" : "hsl(var(--risk-stable))",
                      }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>

      {/* Fourth-Party Graph */}
      <StaggerItem>
        <Card className="border-border/30 glass-card rounded-lg">
          <CardHeader className="pb-3 pt-6 px-6">
            <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
              <div className="h-8 w-8 rounded-xl bg-primary/8 border border-primary/8 flex items-center justify-center">
                <Share2 className="h-4 w-4 text-primary" />
              </div>
              Fourth-Party Dependency Map
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <FourthPartyGraph vendorName={vendor.name} />
          </CardContent>
        </Card>
      </StaggerItem>

      {/* Active Triggers */}
      {vendor.triggers.length > 0 && (
        <StaggerItem>
          <Card className="border-border/30 glass-card rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
                <div className="h-8 w-8 rounded-xl bg-risk-high/8 border border-risk-high/8 flex items-center justify-center">
                  <AlertTriangle className="h-4 w-4 text-risk-high" />
                </div>
                Active Triggers
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="space-y-2.5">
                {vendor.triggers.map((trigger, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg border border-risk-high/10 bg-risk-high/[0.03] px-5 py-3.5 group hover:bg-risk-high/[0.06] transition-colors">
                    <span className="h-2 w-2 rounded-full bg-risk-high flex-shrink-0 animate-pulse" />
                    <span className="text-[13px] text-foreground font-body">{trigger}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </StaggerItem>
      )}

      <StaggerContainer className="grid gap-5 lg:grid-cols-3">
        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
                <Activity className="h-4 w-4 text-primary" />
                Score History
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-6 pb-6">
              {history.slice(0, 6).map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border/30 bg-white px-3 py-2">
                  <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-display font-semibold text-foreground">
                        {entry.oldComposite}{" -> "}{entry.newComposite}
                      </span>
                    <span className="text-[10px] text-muted-foreground">{new Date(entry.timestamp).toLocaleDateString("en-IN")}</span>
                  </div>
                  <p className="mt-1 truncate text-[10px] text-muted-foreground">{entry.triggerSignal}</p>
                </div>
              ))}
              {history.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No score history yet.</p>}
            </CardContent>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
                <Radio className="h-4 w-4 text-primary" />
                Recent Signals
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-6 pb-6">
              {signals.slice(0, 6).map((signal) => (
                <div key={signal.id} className="rounded-lg border border-border/30 bg-white px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-display font-semibold text-foreground">{signal.signal_type ?? signal.source}</span>
                    <span className="text-[10px] text-muted-foreground">{signal.confidence ? `${Math.round(signal.confidence * 100)}%` : "n/a"}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{signal.parsed_summary ?? "No summary"}</p>
                </div>
              ))}
              {signals.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No vendor signals yet.</p>}
            </CardContent>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
                <ScrollText className="h-4 w-4 text-primary" />
                Audit & Incidents
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-6 pb-6">
              {incidents.slice(0, 3).map((incident) => (
                <div key={incident.id} className="rounded-lg border border-risk-high/20 bg-risk-high/5 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-display font-semibold text-foreground">{incident.signal_type}</span>
                    <span className="rounded-lg bg-white px-2 py-0.5 text-[10px] text-risk-high">{incident.state}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{incident.summary}</p>
                </div>
              ))}
              {auditEvents.slice(0, 3).map((event) => (
                <div key={event.id} className="rounded-lg border border-border/30 bg-white px-3 py-2">
                  <p className="text-xs font-display font-semibold text-foreground">{event.action}</p>
                  <p className="mt-1 truncate text-[10px] text-muted-foreground">{event.detail}</p>
                </div>
              ))}
              {incidents.length === 0 && auditEvents.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No audit trail or incidents yet.</p>}
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>

      {/* Alerts + Workflows */}
      <StaggerContainer className="grid gap-5 lg:grid-cols-2">
        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="text-sm font-display font-bold tracking-tight">
                Alerts <span className="text-muted-foreground/50 font-normal font-body">({vendorAlerts.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              {vendorAlerts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center font-body">No active alerts.</p>
              ) : (
                <div className="space-y-2.5">
                  {vendorAlerts.map((alert) => (
                    <div key={alert.id} className="rounded-lg border border-border/20 p-4 hover:bg-secondary/10 transition-colors group">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-display font-bold text-foreground group-hover:text-primary transition-colors">{alert.title}</span>
                        <RiskBadge band={alert.severity} />
                      </div>
                      <p className="mt-1.5 text-[10px] text-muted-foreground font-body">{alert.dimension ?? "Uncategorized"} • {alert.status}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="border-border/30 glass-card h-full rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="text-sm font-display font-bold tracking-tight">
                Workflows <span className="text-muted-foreground/50 font-normal font-body">({vendorWorkflows.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              {vendorWorkflows.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center font-body">No active workflows.</p>
              ) : (
                <div className="space-y-2.5">
                  {vendorWorkflows.map((w) => (
                    <div key={w.id} className="rounded-lg border border-border/20 p-4">
                      <p className="text-xs font-display font-bold text-foreground">{w.title}</p>
                      <div className="mt-2 flex items-center gap-2.5 text-[10px] text-muted-foreground flex-wrap font-body">
                        <span className={`rounded-lg px-2 py-0.5 font-display font-semibold ${w.status === "open" ? "bg-risk-watch/8 text-risk-watch" : w.status === "in_progress" ? "bg-primary/8 text-primary" : "bg-secondary text-secondary-foreground"}`}>
                          {w.status.replace("_", " ")}
                        </span>
                        <span>→ {w.assignedTo ?? "Unassigned"}</span>
                        <span>Due: {w.dueDate ? new Date(w.dueDate).toLocaleDateString() : "Not set"}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>
    </PageTransition>
  );
}
