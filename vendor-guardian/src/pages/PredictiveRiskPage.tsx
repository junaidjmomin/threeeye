import { useState, type FormEvent } from "react";
import {
  TrendingUp, Brain, AlertTriangle, CheckCircle, Loader2,
  ChevronDown, Activity, Sparkles, BarChart2
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  RadialBarChart, RadialBar, Cell,
} from "recharts";
import {
  useTopRiskVendors,
  useAnalyzeVendor,
  useVendorForecast,
  type TopRiskVendor,
} from "@/hooks/api/usePredictiveRisk";
import { chartTheme } from "@/lib/chartTheme";

// ── Helpers ────────────────────────────────────────────────────────────────

const bandColors: Record<string, string> = {
  CRITICAL: chartTheme.critical,
  HIGH: chartTheme.high,
  WATCH: chartTheme.watch,
  STABLE: chartTheme.stable,
};

const bandTextClass: Record<string, string> = {
  CRITICAL: "text-risk-critical",
  HIGH: "text-risk-high",
  WATCH: "text-risk-watch",
  STABLE: "text-risk-stable",
};

const trendIcon = {
  DETERIORATING: { icon: TrendingUp, cls: "text-risk-high rotate-180", label: "Deteriorating" },
  IMPROVING: { icon: TrendingUp, cls: "text-risk-stable", label: "Improving" },
  STABLE: { icon: Activity, cls: "text-risk-watch", label: "Stable" },
};

// ── Probability Gauge (Radial Bar) ─────────────────────────────────────────

function ProbabilityGauge({ probability, band }: { probability: number; band: string }) {
  const color = bandColors[band] ?? chartTheme.watch;
  const pct = Math.round(probability * 100);

  return (
    <div className="relative flex items-center justify-center">
      <RadialBarChart
        width={80}
        height={80}
        innerRadius={28}
        outerRadius={38}
        data={[{ value: pct, fill: color }]}
        startAngle={90}
        endAngle={-270}
      >
        <RadialBar dataKey="value" background={{ fill: chartTheme.grid }} cornerRadius={4}>
          <Cell fill={color} />
        </RadialBar>
      </RadialBarChart>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-sm font-black" style={{ color }}>{pct}%</span>
      </div>
    </div>
  );
}

// ── Vendor Risk Card ───────────────────────────────────────────────────────

function VendorRiskCard({
  vendor,
  isSelected,
  onClick,
}: {
  vendor: TopRiskVendor;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left bento-card !p-5 !rounded-lg transition-all duration-300 ${
        isSelected
          ? "border border-primary/20 shadow-lg shadow-primary/5"
          : "hover:border-border/50"
      }`}
    >
      <div className="flex items-start gap-3">
        <ProbabilityGauge probability={vendor.failure_probability} band={vendor.projected_risk_band} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className="text-[12px] font-display font-bold text-foreground truncate">{vendor.vendor}</p>
            <span className={`text-[9px] font-mono font-bold flex-shrink-0 ${bandTextClass[vendor.projected_risk_band]}`}>
              {vendor.projected_risk_band}
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground font-body leading-relaxed line-clamp-2">
            {vendor.risk_narrative}
          </p>
          <div className="mt-2">
            <span className="text-[9px] text-muted-foreground/60 font-mono">
              Confidence: {Math.round(vendor.confidence_score * 100)}% · {vendor.model_used === "lightgbm" ? "LightGBM" : "Heuristic"}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

// ── 12-Month Forecast Chart ────────────────────────────────────────────────

function ForecastChart({ vendorId }: { vendorId: string }) {
  const { data: forecast, isLoading, isError } = useVendorForecast(vendorId);

  if (isLoading) {
    return (
      <div className="h-[240px] flex items-center justify-center">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-xs font-body">Loading 12-month forecast…</span>
        </div>
      </div>
    );
  }

  if (isError || !forecast) {
    return (
      <div className="h-[240px] flex items-center justify-center text-xs text-muted-foreground font-body">
        Forecast data unavailable
      </div>
    );
  }

  const { icon: TrendIcon, cls: trendCls, label: trendLabel } = trendIcon[forecast.trend_direction];
  const chartData = forecast.monthly_forecast.map((m) => ({
    ...m,
    probability_pct: Math.round(m.failure_probability * 100),
  }));

  return (
    <div className="space-y-3">
      {/* Trend badge */}
      <div className="flex items-center gap-3">
        <div className={`flex items-center gap-1.5 text-[11px] font-display font-bold ${trendCls}`}>
          <TrendIcon className="h-3.5 w-3.5" />
          {trendLabel} trend
        </div>
        <span className="text-[10px] text-muted-foreground font-body">
          · Current band: <span className={`font-bold ${bandTextClass[forecast.current_risk_band]}`}>{forecast.current_risk_band}</span>
        </span>
      </div>

      {/* Area chart */}
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={chartData} margin={{ left: -20, right: 8, top: 5, bottom: 0 }}>
          <defs>
            <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={chartTheme.high} stopOpacity={0.2} />
              <stop offset="95%" stopColor={chartTheme.high} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="month"
            tick={{ fontSize: 9, fill: chartTheme.mutedText, fontFamily: "JetBrains Mono,monospace" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 9, fill: chartTheme.mutedText, fontFamily: "JetBrains Mono,monospace" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip
            contentStyle={{
              background: chartTheme.tooltipBg,
              border: `1px solid ${chartTheme.border}`,
              borderRadius: "14px",
              fontSize: "11px",
              fontFamily: "JetBrains Mono,monospace",
              boxShadow: "0 12px 40px -12px rgba(0,0,0,0.6)",
            }}
            formatter={(value: number, name: string) => [`${value}%`, "Failure probability"]}
            labelStyle={{ color: chartTheme.tooltipText, marginBottom: 4 }}
          />
          <Area
            type="monotone"
            dataKey="probability_pct"
            stroke={chartTheme.high}
            fill="url(#forecastGrad)"
            strokeWidth={2}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>

      {/* Reference lines */}
      <div className="flex items-center gap-4 text-[9px] font-mono text-muted-foreground">
        <span className="flex items-center gap-1"><span className="h-0.5 w-3 rounded bg-risk-high inline-block" /> High risk threshold (50%)</span>
        <span className="flex items-center gap-1"><span className="h-0.5 w-3 rounded bg-risk-watch inline-block" /> Watch threshold (25%)</span>
      </div>
    </div>
  );
}

// ── Risk Factor Chips ──────────────────────────────────────────────────────

function RiskFactors({ factors }: { factors: string[] }) {
  if (!factors.length) return null;
  return (
    <div className="space-y-2">
      {factors.map((factor, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="h-5 w-5 rounded-lg bg-risk-high/10 flex items-center justify-center flex-shrink-0 mt-0.5">
            <AlertTriangle className="h-3 w-3 text-risk-high" />
          </span>
          <p className="text-[11px] font-body text-foreground/80 leading-relaxed">{factor}</p>
        </div>
      ))}
    </div>
  );
}

function AdHocAnalysisPanel({ defaultVendor }: { defaultVendor?: string }) {
  const analyzeVendor = useAnalyzeVendor();
  const [form, setForm] = useState({
    vendor_name: defaultVendor ?? "",
    sla_score: "82",
    cybersecurity_score: "70",
    incident_count: "2",
    financial_health: "76",
    compliance_score: "78",
    downtime_hours: "4",
    regulatory_flags: "0",
    patching_delay_days: "10",
    audit_findings: "1",
    risk_trend: "0",
    vendor_tier: "material",
    previous_incidents: "1",
  });

  const setValue = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const num = (value: string) => (value === "" ? undefined : Number(value));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    analyzeVendor.mutate({
      vendor_name: form.vendor_name || defaultVendor,
      sla_score: num(form.sla_score),
      cybersecurity_score: num(form.cybersecurity_score),
      incident_count: num(form.incident_count),
      financial_health: num(form.financial_health),
      compliance_score: num(form.compliance_score),
      downtime_hours: num(form.downtime_hours),
      regulatory_flags: num(form.regulatory_flags),
      patching_delay_days: num(form.patching_delay_days),
      audit_findings: num(form.audit_findings),
      risk_trend: num(form.risk_trend),
      vendor_tier: form.vendor_tier,
      previous_incidents: num(form.previous_incidents),
    });
  };

  return (
    <Card className="border-border/30 glass-card rounded-lg">
      <CardHeader className="pb-2 pt-5 px-6">
        <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
          <Sparkles className="h-4 w-4 text-primary" />
          Ad-hoc Failure Analysis
        </CardTitle>
      </CardHeader>
      <CardContent className="px-6 pb-6">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <label className="space-y-1 md:col-span-2">
              <span className="text-[10px] font-semibold text-muted-foreground">Vendor name</span>
              <input value={form.vendor_name} onChange={(e) => setValue("vendor_name", e.target.value)} placeholder={defaultVendor ?? "Vendor name"} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-muted-foreground">Tier</span>
              <select value={form.vendor_tier} onChange={(e) => setValue("vendor_tier", e.target.value)} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
                <option value="standard">Standard</option>
                <option value="significant">Significant</option>
                <option value="material">Material</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-muted-foreground">Cyber score</span>
              <input type="number" min="0" max="100" value={form.cybersecurity_score} onChange={(e) => setValue("cybersecurity_score", e.target.value)} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm" />
            </label>
            {[
              ["sla_score", "SLA"],
              ["incident_count", "Incidents"],
              ["financial_health", "Financial"],
              ["compliance_score", "Compliance"],
              ["downtime_hours", "Downtime"],
              ["regulatory_flags", "Reg flags"],
              ["patching_delay_days", "Patch delay"],
              ["audit_findings", "Findings"],
            ].map(([key, label]) => (
              <label key={key} className="space-y-1">
                <span className="text-[10px] font-semibold text-muted-foreground">{label}</span>
                <input type="number" value={form[key as keyof typeof form]} onChange={(e) => setValue(key as keyof typeof form, e.target.value)} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm" />
              </label>
            ))}
          </div>
          <button type="submit" disabled={analyzeVendor.isPending} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {analyzeVendor.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
            Analyze scenario
          </button>
        </form>
        {analyzeVendor.data && (
          <div className="mt-4 rounded-lg border border-primary/15 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-sm font-bold text-foreground">{analyzeVendor.data.vendor}</span>
              <span className={`font-mono text-sm font-bold ${bandTextClass[analyzeVendor.data.projected_risk_band] ?? "text-primary"}`}>
                {Math.round(analyzeVendor.data.failure_probability * 100)}% / {analyzeVendor.data.projected_risk_band}
              </span>
              <span className="text-xs text-muted-foreground">Confidence {Math.round(analyzeVendor.data.confidence_score * 100)}%</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{analyzeVendor.data.risk_narrative}</p>
          </div>
        )}
        {analyzeVendor.isError && <p className="mt-3 rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Predictive analysis failed.</p>}
      </CardContent>
    </Card>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────

export default function PredictiveRiskPage() {
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);

  const { data: topVendors = [], isLoading, isError } = useTopRiskVendors();

  const selectedVendor = topVendors.find((v) => v.vendor_id === selectedVendorId);

  // Auto-select first vendor on load
  if (topVendors.length > 0 && !selectedVendorId) {
    setSelectedVendorId(topVendors[0].vendor_id);
  }

  return (
    <PageTransition className="space-y-5 p-5 lg:p-7 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-lg bg-gradient-to-br from-rbi/15 to-rbi/5 border border-rbi/10 flex items-center justify-center">
          <Brain className="h-6 w-6 text-rbi" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">12-Month Risk Forecast</h1>
          <p className="text-[12px] text-muted-foreground mt-0.5 font-body">
            LightGBM-powered vendor failure probability modeling with explainable AI risk factors
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2 rounded-xl bg-primary/5 border border-primary/10 px-4 py-2">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span className="text-[10px] font-mono text-muted-foreground">
            LightGBM · 500 synthetic records · 4-class multiclass
          </span>
        </div>
      </div>

      {isLoading && (
        <Card className="border-border/30 glass-card rounded-lg">
          <CardContent className="p-8 flex items-center gap-3 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm font-body">Running predictive models…</span>
          </CardContent>
        </Card>
      )}

      {isError && (
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-6">
            <p className="font-display text-sm font-bold text-risk-high">Could not load predictive risk data.</p>
            <p className="text-xs text-muted-foreground mt-1 font-body">Ensure the backend is running with LightGBM model trained.</p>
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && (
        <>
        <AdHocAnalysisPanel defaultVendor={selectedVendor?.vendor} />
        <StaggerContainer className="grid gap-5 lg:grid-cols-3">
          {/* Left: Vendor list */}
          <StaggerItem className="lg:col-span-1">
            <Card className="border-border/30 glass-card rounded-lg h-full">
              <CardHeader className="pb-2 pt-5 px-5">
                <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
                  <BarChart2 className="h-4 w-4 text-risk-high" />
                  Vendors by Failure Risk
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4 space-y-3 max-h-[680px] overflow-y-auto">
                {topVendors.map((vendor) => (
                  <VendorRiskCard
                    key={vendor.vendor_id}
                    vendor={vendor}
                    isSelected={selectedVendorId === vendor.vendor_id}
                    onClick={() => setSelectedVendorId(vendor.vendor_id)}
                  />
                ))}
              </CardContent>
            </Card>
          </StaggerItem>

          {/* Right: Detail panels */}
          <StaggerItem className="lg:col-span-2">
            <div className="space-y-5">
              {/* 12-Month forecast chart */}
              <Card className="border-border/30 glass-card rounded-lg">
                <CardHeader className="pb-2 pt-5 px-6">
                  <CardTitle className="flex items-center gap-3 text-sm font-display font-bold">
                    <div className="h-8 w-8 rounded-xl bg-risk-high/8 border border-risk-high/10 flex items-center justify-center">
                      <TrendingUp className="h-4 w-4 text-risk-high" />
                    </div>
                    12-Month Failure Probability Trajectory
                    {selectedVendor && (
                      <span className="ml-auto text-[11px] font-body font-normal text-muted-foreground">
                        {selectedVendor.vendor}
                      </span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-6 pb-6">
                  {selectedVendorId ? (
                    <ForecastChart vendorId={selectedVendorId} />
                  ) : (
                    <div className="h-[240px] flex items-center justify-center text-sm text-muted-foreground font-body">
                      Select a vendor to view forecast
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Explainability + Narrative */}
              {selectedVendor && (
                <StaggerContainer className="grid gap-4 sm:grid-cols-2">
                  {/* Risk factors */}
                  <StaggerItem>
                    <Card className="border-border/30 glass-card rounded-lg h-full">
                      <CardHeader className="pb-2 pt-5 px-5">
                        <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
                          <div className="h-7 w-7 rounded-xl bg-risk-high/8 flex items-center justify-center">
                            <AlertTriangle className="h-3.5 w-3.5 text-risk-high" />
                          </div>
                          Why Is This Vendor At Risk?
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-5 pb-5">
                        <RiskFactors factors={selectedVendor.top_risk_factors} />
                      </CardContent>
                    </Card>
                  </StaggerItem>

                  {/* Narrative + stats */}
                  <StaggerItem>
                    <Card className="border-border/30 glass-card rounded-lg h-full">
                      <CardHeader className="pb-2 pt-5 px-5">
                        <CardTitle className="flex items-center gap-2 text-sm font-display font-bold">
                          <div className="h-7 w-7 rounded-xl bg-primary/8 flex items-center justify-center">
                            <Brain className="h-3.5 w-3.5 text-primary" />
                          </div>
                          AI Risk Narrative
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-5 pb-5 space-y-4">
                        <p className="text-[11px] font-body text-muted-foreground leading-relaxed">
                          {selectedVendor.risk_narrative}
                        </p>

                        <div className="grid grid-cols-2 gap-3">
                          {[
                            {
                              label: "Failure Prob.",
                              value: `${Math.round(selectedVendor.failure_probability * 100)}%`,
                              cls: bandTextClass[selectedVendor.projected_risk_band],
                            },
                            {
                              label: "Confidence",
                              value: `${Math.round(selectedVendor.confidence_score * 100)}%`,
                              cls: "text-primary",
                            },
                            {
                              label: "Risk Band",
                              value: selectedVendor.projected_risk_band,
                              cls: bandTextClass[selectedVendor.projected_risk_band],
                            },
                            {
                              label: "Model",
                              value: selectedVendor.model_used === "lightgbm" ? "LightGBM" : "Heuristic",
                              cls: "text-muted-foreground",
                            },
                          ].map(({ label, value, cls }) => (
                            <div key={label} className="bento-card !p-3 !rounded-xl">
                              <p className="text-[9px] text-muted-foreground/60 font-body tracking-widest mb-1">{label.toUpperCase()}</p>
                              <p className={`text-sm font-mono font-bold ${cls}`}>{value}</p>
                            </div>
                          ))}
                        </div>

                        {selectedVendor.model_used === "lightgbm" ? (
                          <div className="flex items-center gap-2 text-[10px] font-body text-risk-stable">
                            <CheckCircle className="h-3 w-3" />
                            Pre-trained LightGBM model active
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-[10px] font-body text-risk-watch">
                            <Activity className="h-3 w-3" />
                            Heuristic fallback (run train_model.py)
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </StaggerItem>
                </StaggerContainer>
              )}
            </div>
          </StaggerItem>
        </StaggerContainer>
        </>
      )}
    </PageTransition>
  );
}
