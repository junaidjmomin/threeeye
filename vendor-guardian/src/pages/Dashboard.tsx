import { ArrowDown, Building2, AlertTriangle, Eye, TrendingDown, Shield, Grid3X3, Activity, Layers, Sparkles, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { type DashboardSummary, type RiskBand } from "@/data/types";
import { useDashboardSummary } from "@/hooks/api/useDashboard";
import { useVendors } from "@/hooks/api/useVendors";
import { useAlerts } from "@/hooks/api/useAlerts";
import { RiskBadge } from "@/components/RiskBadge";
import { ScoreGauge } from "@/components/ScoreGauge";
import { CertInClock } from "@/components/CertInClock";
import { RiskOrb } from "@/components/RiskOrb";
import { RiskHeatmap } from "@/components/D3RiskHeatmap";
import { ConcentrationTreemap } from "@/components/D3ConcentrationTreemap";
import { AlertTimeline } from "@/components/D3AlertTimeline";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { useNavigate } from "react-router-dom";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { chartTheme } from "@/lib/chartTheme";

function SectionCard({ icon: Icon, title, iconBg = "bg-primary/8", iconColor = "text-primary", children, className = "" }: { icon: any; title: string; iconBg?: string; iconColor?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={`border-border glass-card rounded-lg overflow-hidden ${className}`}>
      <CardHeader className="pb-3 pt-5 px-5">
        <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
          <div className={`h-8 w-8 rounded-lg ${iconBg} border border-primary/10 flex items-center justify-center`}>
            <Icon className={`h-4 w-4 ${iconColor}`} />
          </div>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5">{children}</CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { data: dashboard, isLoading, isError } = useDashboardSummary();
  const { data: apiVendors = [] } = useVendors();
  const { data: apiAlerts = [] } = useAlerts();

  const emptyDashboard: DashboardSummary = {
    aggregateScore: 0,
    vendorCountsByBand: { critical: 0, high: 0, watch: 0, stable: 0 },
    activeCertInClocks: [],
    newAlertsCount: 0,
    criticalVendors: [],
    riskTrendData: [],
    complianceSummary: [],
  };

  const summary = dashboard ?? emptyDashboard;
  const vendors = apiVendors;
  const alerts = apiAlerts;
  const activeClocks = summary.activeCertInClocks;
  const newAlerts = summary.newAlertsCount;
  const aggregateScore = summary.aggregateScore;

  const riskCounts = [
    { label: "Critical", count: summary.vendorCountsByBand.critical ?? 0, colorClass: "text-risk-critical-foreground", bgClass: "bg-risk-critical-foreground/8", borderClass: "border-risk-critical-foreground/10", dotClass: "bg-risk-critical-foreground" },
    { label: "High Risk", count: summary.vendorCountsByBand.high ?? 0, colorClass: "text-risk-high", bgClass: "bg-risk-high/8", borderClass: "border-risk-high/10", dotClass: "bg-risk-high" },
    { label: "Watch", count: summary.vendorCountsByBand.watch ?? 0, colorClass: "text-risk-watch", bgClass: "bg-risk-watch/8", borderClass: "border-risk-watch/10", dotClass: "bg-risk-watch" },
    { label: "Stable", count: summary.vendorCountsByBand.stable ?? 0, colorClass: "text-risk-stable", bgClass: "bg-risk-stable/8", borderClass: "border-risk-stable/10", dotClass: "bg-risk-stable" },
  ];

  if (isLoading) {
    return (
      <PageTransition className="p-5 lg:p-7 max-w-[1600px] mx-auto">
        <Card className="border-border glass-card rounded-lg">
          <CardContent className="p-8 text-sm text-muted-foreground font-body">Loading live command center data...</CardContent>
        </Card>
      </PageTransition>
    );
  }

  if (isError) {
    return (
      <PageTransition className="p-5 lg:p-7 max-w-[1600px] mx-auto">
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-8">
            <p className="font-display text-sm font-bold text-risk-high">Backend data could not be loaded.</p>
            <p className="mt-2 text-xs text-muted-foreground font-body">Check that FastAPI is running on the configured API URL and that you are logged in.</p>
          </CardContent>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-5 p-5 lg:p-7 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border bg-white p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center">
            <Eye className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Command Center</h1>
            <p className="text-[12px] text-muted-foreground mt-0.5 font-body flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-risk-stable animate-pulse inline-block" />
              Live • Mon, 04 Mar 2024 — 09:04 IST
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {newAlerts > 0 && (
            <button onClick={() => navigate("/alerts")} className="relative flex items-center gap-2.5 rounded-lg border border-risk-critical-foreground/30 bg-risk-critical-foreground/10 px-5 py-2.5 text-xs font-display font-bold text-risk-critical-foreground hover:bg-risk-critical-foreground/20 transition-all hover:-translate-y-0.5 hover:shadow-md group overflow-hidden">
              <span className="absolute inset-0 bg-risk-critical-foreground/10 opacity-0 group-hover:opacity-100 transition-opacity animate-pulse" />
              <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
              <span className="relative z-10 uppercase tracking-wider">{newAlerts} Critical Alert{newAlerts > 1 ? "s" : ""}</span>
              <ArrowUpRight className="h-3 w-3 relative z-10" />
            </button>
          )}
        </div>
      </div>

      {/* CERT-In Clocks */}
      {activeClocks.length > 0 && (
        <StaggerContainer className="grid gap-4 sm:grid-cols-2">
          {activeClocks.map((clock) => (
            <StaggerItem key={clock.vendorId}>
              <CertInClock vendorName={clock.vendorName} remaining={clock.remaining} />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}

      {/* Hero Row — Orb + Risk Counts */}
      <StaggerContainer className="grid gap-4 grid-cols-2 lg:grid-cols-6">
        <StaggerItem className="col-span-2">
          <Card className="border-border glass-card overflow-hidden h-full rounded-lg shine-sweep relative group hover:border-primary/20 transition-all duration-300">
            <CardContent className="p-0">
              <RiskOrb score={aggregateScore} />
            </CardContent>
            <div className="absolute bottom-3 left-0 right-0 flex justify-center">
              <div className="glass rounded-full px-4 py-1.5 flex items-center gap-2">
                <Sparkles className="h-3 w-3 text-primary" />
                <span className="text-[10px] font-body text-muted-foreground">AI Risk Assessment</span>
              </div>
            </div>
          </Card>
        </StaggerItem>

        {riskCounts.map((item) => (
          <StaggerItem key={item.label}>
            <Card className={`border-border glass-card h-full rounded-xl group ${item.borderClass} transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-default`}>
              <CardContent className="flex flex-col items-start justify-center p-5 h-full relative overflow-hidden">
                <div className={`absolute top-0 right-0 w-24 h-24 ${item.bgClass} rounded-full blur-[30px] -translate-y-1/2 translate-x-1/3 group-hover:scale-150 transition-transform duration-700`} />
                <div className="flex items-center justify-between w-full mb-3">
                  <span className="text-xs font-display font-bold uppercase tracking-widest text-muted-foreground">{item.label}</span>
                  <div className={`h-2.5 w-2.5 rounded-full ${item.dotClass} ${item.label === 'Critical' ? 'animate-pulse shadow-[0_0_8px_rgba(220,38,38,0.6)]' : ''} group-hover:scale-125 transition-transform`} />
                </div>
                <span className={`font-mono text-5xl font-black ${item.colorClass} tracking-tight`}>{item.count}</span>
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </StaggerContainer>

      {/* Critical Vendors + Trend */}
      <StaggerContainer className="grid gap-5 lg:grid-cols-3">
        <StaggerItem className="lg:col-span-2">
          <SectionCard icon={AlertTriangle} title="Critical & High Risk Vendors" iconBg="bg-risk-high/8" iconColor="text-risk-high">
            <div className="divide-y divide-border/20 -mx-5 px-0">
              {summary.criticalVendors.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-muted-foreground font-body">No critical or high-risk vendors.</p>
              ) : (
                summary.criticalVendors.map((vendor) => {
                  const fullVendor = vendors.find((item) => item.id === vendor.id);
                  const scoreDelta = Math.abs(vendor.change);
                  return (
                    <button
                      key={vendor.id}
                      onClick={() => navigate(`/vendors/${vendor.id}`)}
                      className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-secondary/15 transition-all duration-200 group"
                    >
                      <div className="flex items-center gap-4">
                        <div className="relative">
                          <ScoreGauge score={vendor.compositeScore} previousScore={fullVendor?.previousScore ?? undefined} size="sm" showDelta={false} />
                          {vendor.riskBand === 'critical' && (
                            <div className="absolute inset-0 rounded-full border border-risk-critical-foreground animate-ping opacity-30" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-display font-bold text-foreground group-hover:text-primary transition-colors">{vendor.name}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5 font-body">{fullVendor?.category ?? "Vendor risk"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right hidden sm:block">
                          <div className="flex items-center gap-1 text-risk-high">
                            <ArrowDown className="h-3 w-3" />
                            <span className="font-mono text-xs font-bold">{scoreDelta}</span>
                          </div>
                          <p className="text-[10px] text-muted-foreground truncate max-w-[180px] mt-0.5 font-body">{vendor.trigger || fullVendor?.triggers[0] || "Active risk trigger"}</p>
                        </div>
                        <RiskBadge band={vendor.riskBand as RiskBand} />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </SectionCard>
        </StaggerItem>

        <StaggerItem>
          <SectionCard icon={TrendingDown} title="Risk Posture Trend" iconBg="bg-risk-watch/8" iconColor="text-risk-watch">
            <div className="-mx-2">
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={summary.riskTrendData}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartTheme.primary} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={chartTheme.primary} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: chartTheme.mutedText }} axisLine={false} tickLine={false} />
                  <YAxis domain={[40, 80]} tick={{ fontSize: 10, fill: chartTheme.mutedText }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: chartTheme.tooltipBg, color: chartTheme.tooltipText, border: `1px solid ${chartTheme.border}`, borderRadius: "8px", fontSize: "11px", fontFamily: "'Fira Code', monospace", boxShadow: "0 12px 30px -18px rgba(31,41,55,0.45)" }} />
                  <Area type="monotone" dataKey="score" stroke={chartTheme.primary} fill="url(#scoreGrad)" strokeWidth={2.5} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </StaggerItem>
      </StaggerContainer>

      {/* Regulatory Exposure */}
      <StaggerItem>
        <SectionCard icon={Shield} title="Regulatory Exposure" iconBg="bg-rbi/8" iconColor="text-rbi">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {summary.complianceSummary.slice(0, 4).map((item) => (
              <div key={item.regulation} className="bento-card !p-5 !rounded-lg group">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] text-primary/50 font-body font-bold uppercase tracking-[0.15em]">{item.category}</span>
                  <span className="font-mono text-lg font-black text-foreground">{item.score}%</span>
                </div>
                <div className="h-2 rounded-full bg-secondary/40 overflow-hidden mb-3">
                  <div
                    className="h-full rounded-full transition-all duration-1000"
                    style={{
                      width: `${item.score}%`,
                      backgroundColor: item.score >= 70 ? "hsl(var(--risk-stable))" : item.score >= 50 ? "hsl(var(--risk-watch))" : "hsl(var(--risk-high))",
                    }}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground leading-relaxed font-body line-clamp-2 capitalize">{item.status.replace("_", " ")}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      </StaggerItem>

      {/* Heatmap + Distribution */}
      <StaggerContainer className="grid gap-5 lg:grid-cols-2">
        <StaggerItem>
          <SectionCard icon={Grid3X3} title="Vendor × Dimension Heatmap">
            <div className="-mx-2">
              <RiskHeatmap vendors={vendors} />
            </div>
          </SectionCard>
        </StaggerItem>
        <StaggerItem>
          <SectionCard icon={Layers} title="Vendor Distribution">
            <div className="-mx-2">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={summary.riskTrendData} barCategoryGap="20%">
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: chartTheme.mutedText }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: chartTheme.mutedText }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: chartTheme.tooltipBg, color: chartTheme.tooltipText, border: `1px solid ${chartTheme.border}`, borderRadius: "8px", fontSize: "11px", fontFamily: "'Fira Code', monospace" }} />
                  <Bar dataKey="critical" stackId="a" fill={chartTheme.critical} radius={[0, 0, 0, 0]} />
                  <Bar dataKey="high" stackId="a" fill={chartTheme.high} fillOpacity={0.65} />
                  <Bar dataKey="watch" stackId="a" fill={chartTheme.watch} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </StaggerItem>
      </StaggerContainer>

      {/* Treemap + Alert Timeline */}
      <StaggerContainer className="grid gap-5 lg:grid-cols-2">
        <StaggerItem>
          <SectionCard icon={Building2} title="Concentration Risk Treemap" iconBg="bg-risk-watch/8" iconColor="text-risk-watch">
            <div className="-mx-2">
              <ConcentrationTreemap vendors={vendors} />
            </div>
          </SectionCard>
        </StaggerItem>
        <StaggerItem>
          <SectionCard icon={Activity} title="Alert History Timeline" iconBg="bg-risk-high/8" iconColor="text-risk-high">
            <div className="-mx-2">
              <AlertTimeline alerts={alerts} />
            </div>
          </SectionCard>
        </StaggerItem>
      </StaggerContainer>
    </PageTransition>
  );
}
