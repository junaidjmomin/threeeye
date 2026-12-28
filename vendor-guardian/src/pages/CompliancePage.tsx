import { useState } from "react";
import { Shield, CheckCircle, AlertCircle, XCircle, ExternalLink, RefreshCw, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCompliance, useRefreshCompliance } from "@/hooks/api/useCompliance";
import { useGenerateReport } from "@/hooks/api/useReports";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";

const statusConfig = {
  compliant:     { icon: CheckCircle, color: "text-risk-stable",      bg: "bg-risk-stable/10",  label: "Compliant"     },
  at_risk:       { icon: AlertCircle, color: "text-risk-watch",        bg: "bg-risk-watch/10",   label: "At Risk"       },
  partial:       { icon: AlertCircle, color: "text-risk-watch",        bg: "bg-risk-watch/10",   label: "Partial"       },
  non_compliant: { icon: XCircle,     color: "text-risk-high",         bg: "bg-risk-high/10",    label: "Non-Compliant" },
  not_assessed:  { icon: AlertCircle, color: "text-muted-foreground",  bg: "bg-secondary",       label: "Not Assessed"  },
};

/** Save a plain-text string as a downloadable file */
function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function CompliancePage() {
  const { data: complianceData = [], isLoading, isError } = useCompliance();
  const refreshCompliance = useRefreshCompliance();
  const generateReport = useGenerateReport();
  const [exporting,  setExporting]    = useState(false);
  const [exportDone, setExportDone]   = useState(false);

  /** POST /compliance/refresh → re-run rule engine, refresh UI */
  const handleRefresh = async () => {
    try {
      await refreshCompliance.mutateAsync();
    } catch {
      alert("Compliance refresh failed. Is the backend running?");
    }
  };

  /**
   * RBI-Ready Export — generates 3 reports (portfolio, RBI summary, board paper)
   * in parallel, concatenates them into one audit package, and downloads as .txt
   */
  const handleExport = async () => {
    setExporting(true);
    setExportDone(false);
    try {
      const period = new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" });
      const types  = ["portfolio_summary", "rbi_summary", "board_paper"] as const;

      const results = await Promise.all(
        types.map((reportType) => generateReport.mutateAsync({ reportType, period, vendor_id: null })),
      );

      const separator = "\n" + "=".repeat(70) + "\n";
      const header = [
        "THIRD EYE - RBI REGULATORY AUDIT PACKAGE",
        `Generated : ${new Date().toLocaleString("en-IN")}`,
        `Period    : ${period}`,
        "=".repeat(70),
      ].join("\n");

      const body = results
        .map((r, i) => `SECTION ${i + 1}: ${r.title}\n${"=".repeat(70)}\n\n${r.content ?? ""}`)
        .join("\n" + separator + "\n");

      const packageContent = header + "\n\n" + body + "\n\n" + "=".repeat(70) + "\n" +
        "End of Third Eye RBI Regulatory Audit Package\n" + "=".repeat(70);


      const dateTag = new Date().toISOString().slice(0, 10);
      downloadTextFile(`ThirdEye_RBI_Audit_Package_${dateTag}.txt`, packageContent);

      setExportDone(true);
      setTimeout(() => setExportDone(false), 4000);
    } catch {
      alert("Export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageTransition className="space-y-6 p-5 lg:p-8 max-w-[1600px] mx-auto">

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-rbi/20 to-rbi/5 flex items-center justify-center">
            <Shield className="h-5 w-5 text-rbi" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Regulatory Compliance</h1>
            <p className="text-xs text-muted-foreground mt-0.5 font-body">Policy-as-Code enforcement — RBI, CERT-In, DPDP Act, SEBI/MCA21</p>
          </div>
        </div>

        {/* Refresh Compliance button */}
        <button
          onClick={handleRefresh}
          disabled={refreshCompliance.isPending}
          className="flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-xs font-display font-bold text-primary hover:bg-primary/20 transition-all disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshCompliance.isPending ? "animate-spin" : ""}`} />
          {refreshCompliance.isPending ? "Running rule engine..." : "Refresh Compliance"}
        </button>
      </div>

      {/* ── Loading / Error ── */}
      {isLoading && (
        <Card className="border-border/40 glass-card rounded-lg">
          <CardContent className="p-6 text-sm text-muted-foreground font-body">Loading compliance data from the API...</CardContent>
        </Card>
      )}
      {isError && (
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-6 text-sm text-risk-high font-display font-bold">Unable to load compliance data from the backend.</CardContent>
        </Card>
      )}

      {/* ── Summary Score Cards ── */}
      <StaggerContainer className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        {complianceData.map((item) => {
          const config = statusConfig[item.status as keyof typeof statusConfig] ?? statusConfig.not_assessed;
          const Icon = config.icon;
          return (
            <StaggerItem key={item.regulation}>
              <Card className="border-border/40 glass-card h-full rounded-lg hover:border-primary/15 transition-all duration-300 group hover:-translate-y-0.5 hover:shadow-lg">
                <CardContent className="p-5 flex flex-col items-center text-center">
                  <span className="text-[9px] font-display font-bold uppercase tracking-[0.2em] text-muted-foreground/60">{item.category}</span>
                  <div className="mt-3 h-11 w-11 rounded-lg bg-secondary/30 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                    <Icon className={`h-5 w-5 ${config.color}`} />
                  </div>
                  <span className="mt-3 font-mono text-2xl font-extrabold text-foreground">{item.score}%</span>
                  <span className={`mt-2 inline-flex rounded-lg px-2.5 py-1 text-[10px] font-display font-bold ${config.bg} ${config.color}`}>{config.label}</span>
                </CardContent>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      {/* ── Detail Cards ── */}
      <StaggerContainer className="space-y-4">
        {complianceData.map((item) => {
          const config = statusConfig[item.status as keyof typeof statusConfig] ?? statusConfig.not_assessed;
          return (
            <StaggerItem key={item.regulation + "-detail"}>
              <Card className="border-border/40 glass-card rounded-lg">
                <CardHeader className="pb-3 pt-6 px-6">
                  <CardTitle className="flex items-center justify-between">
                    <span className="text-sm font-display font-bold text-foreground">{item.regulation}</span>
                    <div className="flex items-center gap-3">
                      <span className={`rounded-xl px-3 py-1.5 text-[10px] font-display font-bold ${config.bg} ${config.color}`}>{config.label}</span>
                      <span className="font-mono text-lg font-extrabold text-foreground">{item.score}%</span>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-6 pb-6">
                  <div className="mb-5 h-2.5 rounded-full bg-secondary/40 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-1000"
                      style={{
                        width: `${item.score}%`,
                        backgroundColor:
                          item.score >= 70 ? "hsl(var(--risk-stable))"
                          : item.score >= 50 ? "hsl(var(--risk-watch))"
                          : "hsl(var(--risk-high))",
                      }}
                    />
                  </div>
                  <div className="space-y-2.5">
                    <p className="text-[9px] font-display font-bold uppercase tracking-[0.2em] text-muted-foreground/60">
                      {item.gaps.length > 0 ? "Compliance Gaps" : "No gaps detected"}
                    </p>
                    {item.gaps.map((gap, i) => (
                      <div key={i} className="flex items-start gap-3 text-xs text-muted-foreground font-body">
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-risk-high/60" />
                        <span className="leading-relaxed">{gap}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-[10px] text-muted-foreground/50 font-body">Last checked: {item.lastChecked ?? "Not checked"}</p>
                </CardContent>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerContainer>

      {/* ── RBI-Ready Export CTA ── */}
      <StaggerItem>
        <Card className="border-border/40 glass-card rounded-lg shine-sweep overflow-hidden">
          <CardContent className="flex items-center justify-between gap-4 p-6 flex-wrap">
            <div>
              <h3 className="text-sm font-display font-bold text-foreground">RBI-Ready Export Mode</h3>
              <p className="text-xs text-muted-foreground mt-1 font-body">
                One-click regulatory report generation — Board papers, audit packages, incident timelines
              </p>
              {exportDone && (
                <p className="text-xs text-risk-stable font-display font-bold mt-1 animate-pulse">
                  ✅ Audit package downloaded successfully!
                </p>
              )}
            </div>
            <button
              onClick={handleExport}
              disabled={exporting}
              className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-xs font-display font-bold text-primary-foreground hover:brightness-110 transition-all shadow-lg shadow-primary/20 hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed shrink-0"
            >
              {exporting
                ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Generating Package…</>
                : <><Download className="h-3.5 w-3.5" /> Export Report</>}
            </button>
          </CardContent>
        </Card>
      </StaggerItem>

    </PageTransition>
  );
}
