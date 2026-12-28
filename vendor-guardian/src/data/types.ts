/**
 * Shared API-facing types used across pages, hooks, and visualizations.
 */

export type RiskBand = "critical" | "high" | "watch" | "stable";

export interface Vendor {
  id: string;
  name: string;
  category: string;
  compositeScore: number;
  previousScore: number | null;
  riskBand: RiskBand;
  tier: "material" | "significant" | "standard";
  contractExpiry: string | null;
  lastAssessed: string | null;
  dimensions: {
    cybersecurity: number;
    regulatory: number;
    operational: number;
    newsLegal: number;
    financialHealth: number;
    dataPrivacy: number;
    concentration: number;
    esg: number;
    fourthParty: number;
  };
  triggers: string[];
  certInClock?: { active: boolean; remaining: string; startedAt: string };
}

export interface Alert {
  id: string;
  vendorId: string;
  vendorName: string;
  severity: RiskBand;
  title: string;
  description: string | null;
  dimension: string | null;
  timestamp: string;
  status: "new" | "acknowledged" | "assigned" | "resolved" | "dismissed";
  assignedTo?: string | null;
}

export interface WorkflowItem {
  id: string;
  vendorId: string;
  vendorName: string;
  title: string;
  priority: "critical" | "high" | "medium" | "low";
  status: "open" | "in_progress" | "pending_review" | "resolved" | "closed";
  assignedTo: string | null;
  assignedRole: string | null;
  createdAt: string;
  dueDate: string | null;
  resolution?: string;
  auditTrailId: string;
}

export interface ComplianceStatus {
  regulation: string;
  category: string;
  score: number;
  status: "compliant" | "at_risk" | "partial" | "non_compliant" | "not_assessed";
  lastChecked: string | null;
  gaps: string[];
}

export interface DashboardSummary {
  aggregateScore: number;
  vendorCountsByBand: Record<string, number>;
  activeCertInClocks: Array<{
    vendorId: string;
    vendorName: string;
    remaining: string;
  }>;
  newAlertsCount: number;
  criticalVendors: Array<{
    id: string;
    name: string;
    compositeScore: number;
    change: number;
    trigger: string;
    riskBand: string;
  }>;
  riskTrendData: Array<{
    date: string;
    score: number;
    critical: number;
    high: number;
    watch: number;
  }>;
  complianceSummary: Array<{
    regulation: string;
    category: string;
    score: number;
    status: string;
  }>;
}

export interface ScoreAuditEntry {
  id: string;
  oldComposite: number;
  newComposite: number;
  oldBand: string;
  newBand: string;
  dimensionAffected: string;
  triggerSignal: string;
  modelVersion: string;
  ruleActivated: string | null;
  regulatoryCitation: string | null;
  recommendedAction: string | null;
  actor: string;
  timestamp: string;
}

export interface Report {
  id: string;
  title: string;
  reportType: string;
  regulation: string | null;
  status: string;
  generatedAt: string | null;
}

export interface ConsortiumNode {
  id: string;
  bank: string;
  status: "online" | "syncing" | "offline" | string;
  lastSignal: string | null;
  vendorsMonitored: number;
}

export interface ConsortiumSignal {
  id: string;
  type: string;
  dimension: string | null;
  vendorHash: string;
  timestamp: string;
  certInRelevant: boolean;
}

export const dimensionLabels: Record<string, string> = {
  cybersecurity: "Cybersecurity Posture",
  regulatory: "Regulatory Compliance",
  operational: "Operational Resilience",
  newsLegal: "News & Legal",
  financialHealth: "Financial Health",
  dataPrivacy: "Data Privacy",
  concentration: "Concentration Risk",
  esg: "ESG Risk",
  fourthParty: "Fourth-Party Exposure",
};

export function getRiskBandColor(band: RiskBand): string {
  switch (band) {
    case "critical": return "text-risk-critical-foreground";
    case "high": return "text-risk-high";
    case "watch": return "text-risk-watch";
    case "stable": return "text-risk-stable";
  }
}

export function getRiskBandBg(band: RiskBand): string {
  switch (band) {
    case "critical": return "bg-risk-critical";
    case "high": return "bg-risk-high/10";
    case "watch": return "bg-risk-watch/10";
    case "stable": return "bg-risk-stable/10";
  }
}

export function getRiskBandLabel(band: RiskBand): string {
  switch (band) {
    case "critical": return "CRITICAL";
    case "high": return "HIGH RISK";
    case "watch": return "WATCH";
    case "stable": return "STABLE";
  }
}
