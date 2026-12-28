import { useEffect, useState, type FormEvent } from "react";
import { Settings, Users, Shield, Bell, Database, Key, Monitor, Server, Globe, Cpu, Loader2, Play, Radio, FlaskConical, PlusCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { useIngestSources, useTestIngestSource, type IngestTestResult } from "@/hooks/api/useIngest";
import { useGenerateRecommendation, useInjectCustomSignal } from "@/hooks/api/useRecommendations";
import { useVendors } from "@/hooks/api/useVendors";

const roles = [
  { role: "CTO / CRO", users: 2, permissions: "Full dashboard, Board reports, trend analysis" },
  { role: "CISO", users: 3, permissions: "Cyber dimension, CERT-In clock, dark web alerts, threat intel" },
  { role: "Compliance Officer", users: 4, permissions: "RBI/DPDP exposure, rule engine, regulatory exports" },
  { role: "Internal Audit", users: 2, permissions: "Historical timeline, evidence packages, immutable audit trail" },
  { role: "Vendor Risk / Procurement", users: 6, permissions: "Vendor scorecards, onboarding, contract tracker" },
  { role: "Business Unit Head", users: 8, permissions: "Assigned vendors only, SLA performance, operational risk" },
];

const integrations = [
  { name: "ServiceNow", status: "connected", icon: Monitor },
  { name: "RSA Archer", status: "connected", icon: Shield },
  { name: "MetricStream", status: "pending", icon: Shield },
  { name: "Microsoft Teams", status: "connected", icon: Bell },
  { name: "BitSight", status: "connected", icon: Globe },
  { name: "SecurityScorecard", status: "pending", icon: Shield },
  { name: "Active Directory / LDAP", status: "connected", icon: Key },
  { name: "CERT-In Feeds", status: "connected", icon: Database },
];

const signalTypes = [
  "CRITICAL_BREACH",
  "DATA_LEAK",
  "REGULATORY_ACTION",
  "OPERATIONAL_FAILURE",
  "FINANCIAL_DISTRESS",
  "NEGATIVE_NEWS",
  "CERT_IN_ADVISORY",
  "MCA_ANOMALY",
  "FOURTH_PARTY_RISK",
];

const dimensions = [
  "cybersecurity",
  "regulatory",
  "operational",
  "newsLegal",
  "financialHealth",
  "dataPrivacy",
  "concentration",
  "esg",
  "fourthParty",
];

function BackendOperationsConsole() {
  const { data: vendors = [] } = useVendors();
  const { data: ingestSources, isLoading: sourcesLoading } = useIngestSources();
  const testIngest = useTestIngestSource();
  const injectCustom = useInjectCustomSignal();
  const generateRecommendation = useGenerateRecommendation();
  const [source, setSource] = useState("");
  const [dispatch, setDispatch] = useState(false);
  const [ingestResult, setIngestResult] = useState<IngestTestResult | null>(null);
  const [signalForm, setSignalForm] = useState({
    vendor_id: "",
    vendor_name: "",
    tier: "material",
    composite_score: "45",
    risk_band: "high",
    signal_type: "CRITICAL_BREACH",
    dimension: "cybersecurity",
    severity: "8",
    regulatory_flag: "CERT_IN",
    summary: "Custom operational risk signal created from the frontend operations console.",
    rule_triggers: "RBI_BOARD_ESCALATION,CERT_IN_MANDATORY_REPORTING",
  });

  useEffect(() => {
    if (!source && ingestSources?.sources?.length) setSource(ingestSources.sources[0].id);
  }, [ingestSources, source]);

  useEffect(() => {
    if (!signalForm.vendor_id && vendors.length > 0) {
      const vendor = vendors[0];
      setSignalForm((prev) => ({
        ...prev,
        vendor_id: vendor.id,
        vendor_name: vendor.name,
        tier: vendor.tier,
        composite_score: String(vendor.compositeScore),
        risk_band: vendor.riskBand,
      }));
    }
  }, [vendors, signalForm.vendor_id]);

  const updateSignal = (key: keyof typeof signalForm, value: string) => {
    setSignalForm((prev) => ({ ...prev, [key]: value }));
  };

  const selectVendor = (vendorId: string) => {
    const vendor = vendors.find((item) => item.id === vendorId);
    setSignalForm((prev) => ({
      ...prev,
      vendor_id: vendorId,
      vendor_name: vendor?.name ?? prev.vendor_name,
      tier: vendor?.tier ?? prev.tier,
      composite_score: vendor ? String(vendor.compositeScore) : prev.composite_score,
      risk_band: vendor?.riskBand ?? prev.risk_band,
    }));
  };

  const runIngest = () => {
    if (!source) return;
    testIngest.mutate(
      { source, dispatch },
      { onSuccess: (result) => setIngestResult(result) },
    );
  };

  const payload = () => ({
    vendor_id: signalForm.vendor_id,
    vendor_name: signalForm.vendor_name,
    tier: signalForm.tier,
    composite_score: Number(signalForm.composite_score || 50),
    risk_band: signalForm.risk_band,
    signal_type: signalForm.signal_type,
    dimension: signalForm.dimension,
    severity: Number(signalForm.severity || 5),
    summary: signalForm.summary,
    regulatory_flag: signalForm.regulatory_flag || null,
    rule_triggers: signalForm.rule_triggers.split(",").map((item) => item.trim()).filter(Boolean),
  });

  const submitSignal = (event: FormEvent, mode: "custom" | "recommendation") => {
    event.preventDefault();
    if (mode === "custom") injectCustom.mutate(payload());
    else generateRecommendation.mutate({ ...payload(), vendor_scores: {} });
  };

  return (
    <StaggerItem>
      <Card className="border-border/40 glass-card rounded-lg">
        <CardHeader className="pb-3 pt-6 px-6">
          <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
            <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <Database className="h-4 w-4 text-primary" />
            </div>
            Backend Operations
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-6">
          <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="rounded-lg border border-border/30 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <Radio className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-display font-bold text-foreground">Ingest connector test</h3>
              </div>
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Source</span>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    disabled={sourcesLoading}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                  >
                    {(ingestSources?.sources ?? []).map((item) => <option key={item.id} value={item.id}>{item.sourceName}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={dispatch} onChange={(e) => setDispatch(e.target.checked)} />
                  Dispatch process_signal tasks
                </label>
                <button onClick={runIngest} disabled={testIngest.isPending || !source} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                  {testIngest.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  Run connector
                </button>
                {ingestResult && (
                  <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                    {ingestResult.source}: fetched {ingestResult.fetched}, normalized {ingestResult.normalized}, dispatched {ingestResult.dispatched}
                  </div>
                )}
                {testIngest.isError && <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Connector test failed.</p>}
              </div>
            </div>

            <div className="rounded-lg border border-border/30 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-display font-bold text-foreground">Custom signal and incident builder</h3>
              </div>
              <form className="space-y-3">
                <div className="grid gap-3 md:grid-cols-3">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Vendor</span>
                    <select value={signalForm.vendor_id} onChange={(e) => selectVendor(e.target.value)} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                      {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Signal type</span>
                    <select value={signalForm.signal_type} onChange={(e) => updateSignal("signal_type", e.target.value)} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                      {signalTypes.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Dimension</span>
                    <select value={signalForm.dimension} onChange={(e) => updateSignal("dimension", e.target.value)} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                      {dimensions.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                </div>
                <div className="grid gap-3 md:grid-cols-4">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Severity</span>
                    <Input type="number" min="1" max="10" value={signalForm.severity} onChange={(e) => updateSignal("severity", e.target.value)} />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Composite</span>
                    <Input type="number" min="0" max="100" value={signalForm.composite_score} onChange={(e) => updateSignal("composite_score", e.target.value)} />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Risk band</span>
                    <select value={signalForm.risk_band} onChange={(e) => updateSignal("risk_band", e.target.value)} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="watch">Watch</option>
                      <option value="stable">Stable</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Regulatory flag</span>
                    <Input value={signalForm.regulatory_flag} onChange={(e) => updateSignal("regulatory_flag", e.target.value)} />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Summary</span>
                  <textarea value={signalForm.summary} onChange={(e) => updateSignal("summary", e.target.value)} className="min-h-20 w-full rounded-md border border-input bg-white px-3 py-2 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Rule triggers, comma-separated</span>
                  <Input value={signalForm.rule_triggers} onChange={(e) => updateSignal("rule_triggers", e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button onClick={(event) => submitSignal(event, "custom")} disabled={injectCustom.isPending || !signalForm.vendor_id} className="inline-flex items-center gap-2 rounded-lg bg-risk-high px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                    {injectCustom.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />}
                    Inject custom simulation
                  </button>
                  <button onClick={(event) => submitSignal(event, "recommendation")} disabled={generateRecommendation.isPending || !signalForm.vendor_id} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                    {generateRecommendation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                    Generate incident recommendation
                  </button>
                </div>
                {(injectCustom.isSuccess || generateRecommendation.isSuccess) && <p className="rounded-lg bg-risk-stable/10 px-3 py-2 text-xs text-risk-stable">Incident created and related feeds invalidated.</p>}
                {(injectCustom.isError || generateRecommendation.isError) && <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Signal operation failed.</p>}
              </form>
            </div>
          </div>
        </CardContent>
      </Card>
    </StaggerItem>
  );
}

export default function SettingsPage() {
  return (
    <PageTransition className="space-y-6 p-5 lg:p-8 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
          <Settings className="h-5 w-5 text-primary" />
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Settings</h1>
      </div>

      <StaggerContainer className="space-y-5">
        {/* RBAC */}
        <StaggerItem>
          <Card className="border-border/40 glass-card rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
                <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Users className="h-4 w-4 text-primary" />
                </div>
                Role-Based Access Control
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="divide-y divide-border/30">
                {roles.map((r) => (
                  <div key={r.role} className="flex items-center justify-between py-4 first:pt-0 last:pb-0 group hover:bg-secondary/10 -mx-2 px-2 rounded-lg transition-colors">
                    <div>
                      <p className="text-sm font-display font-semibold text-foreground">{r.role}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 font-body">{r.permissions}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-extrabold text-foreground">{r.users}</span>
                      <span className="text-[10px] text-muted-foreground/50 font-display">users</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Integrations */}
        <StaggerItem>
          <Card className="border-border/40 glass-card rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
                <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Database className="h-4 w-4 text-primary" />
                </div>
                Integrations
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {integrations.map((int) => {
                  const Icon = int.icon;
                  return (
                    <div key={int.name} className="flex items-center gap-3 rounded-xl border border-border/30 p-4 hover:bg-secondary/15 hover:border-border/50 transition-all group hover:-translate-y-0.5">
                      <div className="h-10 w-10 rounded-xl bg-secondary/30 flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                        <Icon className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-display font-semibold text-foreground truncate">{int.name}</p>
                        <span className={`text-[10px] font-display font-bold ${int.status === "connected" ? "text-risk-stable" : "text-risk-watch"}`}>
                          {int.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </StaggerItem>

        {/* System Info */}
        <StaggerItem>
          <Card className="border-border/40 glass-card rounded-lg">
            <CardHeader className="pb-3 pt-6 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
                <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Cpu className="h-4 w-4 text-primary" />
                </div>
                System Information
              </CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { label: "Deployment", value: "AWS ap-south-1 (Mumbai)", icon: Server },
                  { label: "AI Engine", value: "LLM + ML + Rule Engine", icon: Cpu },
                  { label: "Data Residency", value: "India (RBI Compliant)", icon: Globe },
                  { label: "Encryption", value: "AES-256 / TLS 1.3", icon: Shield },
                  { label: "Audit Logs", value: "Immutable, append-only", icon: Database },
                  { label: "Version", value: "v1.0.0-alpha", icon: Monitor },
                ].map((info) => {
                  const Icon = info.icon;
                  return (
                    <div key={info.label} className="rounded-xl bg-secondary/15 border border-border/20 p-4 flex items-start gap-3 hover:bg-secondary/25 transition-colors">
                      <Icon className="h-4 w-4 text-muted-foreground/50 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-[9px] font-display font-bold text-muted-foreground/50 uppercase tracking-[0.15em]">{info.label}</p>
                        <p className="text-xs font-display font-semibold text-foreground mt-0.5">{info.value}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </StaggerItem>

        <BackendOperationsConsole />
      </StaggerContainer>
    </PageTransition>
  );
}
