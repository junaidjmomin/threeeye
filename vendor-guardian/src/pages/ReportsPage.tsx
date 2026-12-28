import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Building2, Calendar, Download, FileText, Loader2, Plus, Shield } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useGenerateReport, useReport, useReports } from "@/hooks/api/useReports";
import { useVendors } from "@/hooks/api/useVendors";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

function getReportIcon(reportType: string) {
  const normalized = reportType.toLowerCase();
  if (normalized.includes("incident")) return AlertTriangle;
  if (normalized.includes("register") || normalized.includes("concentration")) return Building2;
  if (normalized.includes("compliance") || normalized.includes("board") || normalized.includes("rbi")) return Shield;
  return FileText;
}

function formatReportDate(value: string | null) {
  if (!value) return "Not generated";
  return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const REPORT_TYPES = [
  { type: "portfolio_summary", label: "Portfolio Summary", requiresVendor: false },
  { type: "vendor_risk", label: "Vendor Risk", requiresVendor: true },
  { type: "letter_of_concern", label: "Letter of Concern", requiresVendor: true },
  { type: "remediation_ticket", label: "Remediation Ticket", requiresVendor: true },
  { type: "rbi_summary", label: "RBI Summary", requiresVendor: true },
  { type: "board_paper", label: "Board Paper", requiresVendor: true },
];

function ReportPreviewSheet({ reportId, open, onOpenChange }: { reportId: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: report, isLoading, isError } = useReport(reportId);

  const download = () => {
    if (!report) return;
    const safeTitle = report.title.replace(/[^\w-]/g, "_").substring(0, 60);
    downloadTextFile(`${safeTitle}.txt`, report.content ?? `${report.title}\n\nNo content available.`);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto bg-white sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>Report preview</SheetTitle>
          <SheetDescription>Generated backend content ready for review or download.</SheetDescription>
        </SheetHeader>
        {isLoading && (
          <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading report...
          </div>
        )}
        {isError && <p className="mt-8 rounded-lg bg-risk-high/5 px-3 py-2 text-sm text-risk-high">Unable to load report content.</p>}
        {report && (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-border bg-muted/20 p-4">
              <h3 className="font-display text-lg font-bold text-foreground">{report.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {report.reportType} / {report.regulation ?? "Internal"} / {formatReportDate(report.generatedAt)}
              </p>
            </div>
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-slate-950 p-4 text-xs leading-relaxed text-slate-100">
              {report.content ?? "No content available."}
            </pre>
            <button onClick={download} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              <Download className="h-4 w-4" />
              Download text
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function GenerateReportPanel({ onGenerated }: { onGenerated: (reportId: string) => void }) {
  const { data: vendors = [] } = useVendors();
  const generateReport = useGenerateReport();
  const defaultPeriod = useMemo(
    () => new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    [],
  );
  const [form, setForm] = useState({
    reportType: "portfolio_summary",
    vendor_id: "",
    period: defaultPeriod,
  });
  const selectedType = REPORT_TYPES.find((item) => item.type === form.reportType) ?? REPORT_TYPES[0];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    generateReport.mutate(
      {
        reportType: form.reportType,
        vendor_id: selectedType.requiresVendor ? form.vendor_id : null,
        period: form.period,
      },
      {
        onSuccess: (report) => {
          if (report?.id) onGenerated(report.id);
        },
      },
    );
  };

  return (
    <Card className="border-border/40 glass-card rounded-lg">
      <CardContent className="p-5">
        <form onSubmit={submit} className="grid gap-3 lg:grid-cols-[1.2fr_1.2fr_1fr_auto] lg:items-end">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Report type</label>
            <select
              value={form.reportType}
              onChange={(e) => setForm((prev) => ({ ...prev, reportType: e.target.value }))}
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
            >
              {REPORT_TYPES.map((item) => (
                <option key={item.type} value={item.type}>{item.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Vendor</label>
            <select
              value={form.vendor_id}
              onChange={(e) => setForm((prev) => ({ ...prev, vendor_id: e.target.value }))}
              disabled={!selectedType.requiresVendor}
              required={selectedType.requiresVendor}
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm disabled:bg-muted disabled:text-muted-foreground"
            >
              <option value="">{selectedType.requiresVendor ? "Select vendor" : "Portfolio-wide"}</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Period</label>
            <Input value={form.period} onChange={(e) => setForm((prev) => ({ ...prev, period: e.target.value }))} required />
          </div>
          <button
            type="submit"
            disabled={generateReport.isPending || (selectedType.requiresVendor && !form.vendor_id)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-display font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {generateReport.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Generate
          </button>
        </form>
        {generateReport.isError && <p className="mt-3 rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Report generation failed. Vendor-specific reports require a valid vendor.</p>}
      </CardContent>
    </Card>
  );
}

export default function ReportsPage() {
  const { data: reports = [], isLoading, isError } = useReports();
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  return (
    <PageTransition className="space-y-6 p-5 lg:p-8 max-w-[1600px] mx-auto">
      <ReportPreviewSheet reportId={selectedReportId} open={!!selectedReportId} onOpenChange={(open) => !open && setSelectedReportId(null)} />

      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
            <FileText className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Report Center</h1>
            <p className="text-xs text-muted-foreground mt-0.5 font-body">
              Generate, preview, and download RBI-ready narratives from backend report endpoints.
            </p>
          </div>
        </div>
      </div>

      <GenerateReportPanel onGenerated={setSelectedReportId} />

      {isLoading && (
        <Card className="border-border/40 glass-card rounded-lg">
          <CardContent className="p-6 text-sm text-muted-foreground font-body">Loading reports from the API...</CardContent>
        </Card>
      )}

      {isError && (
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-6 text-sm text-risk-high font-display font-bold">Unable to load reports from the backend.</CardContent>
        </Card>
      )}

      {!isLoading && !isError && reports.length === 0 && (
        <Card className="border-border/40 glass-card rounded-lg">
          <CardContent className="p-10 text-center text-sm text-muted-foreground font-body">
            No reports yet. Generate a portfolio or vendor report above.
          </CardContent>
        </Card>
      )}

      <StaggerContainer className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {reports.map((report) => {
          const Icon = getReportIcon(report.reportType);
          return (
            <StaggerItem key={report.id}>
              <Card className="border-border/40 glass-interactive h-full rounded-lg group hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary/5">
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <div className="rounded-lg bg-secondary/30 p-3 group-hover:bg-primary/10 transition-colors duration-300">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-display font-bold text-foreground group-hover:text-primary transition-colors leading-snug">
                        {report.title}
                      </h3>
                      <p className="mt-1.5 text-[11px] text-muted-foreground font-body">
                        {report.reportType} / {report.regulation ?? "Internal"}
                      </p>
                      <div className="mt-4 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/70 font-body">
                          <Calendar className="h-3 w-3" />
                          {formatReportDate(report.generatedAt)}
                        </div>
                        <button
                          onClick={() => setSelectedReportId(report.id)}
                          className="flex items-center gap-1.5 rounded-lg bg-primary/10 px-4 py-2 text-[11px] font-display font-bold text-primary hover:bg-primary/20 transition-all"
                        >
                          <FileText className="h-3 w-3" />
                          Preview
                        </button>
                      </div>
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
