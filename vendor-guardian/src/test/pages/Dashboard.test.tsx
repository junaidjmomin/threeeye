import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";

vi.mock("@/components/RiskOrb", () => ({
  RiskOrb: () => <div data-testid="risk-orb" />,
}));
vi.mock("@/components/D3RiskHeatmap", () => ({
  RiskHeatmap: () => <div data-testid="risk-heatmap" />,
}));
vi.mock("@/components/D3ConcentrationTreemap", () => ({
  ConcentrationTreemap: () => <div data-testid="concentration-treemap" />,
}));
vi.mock("@/components/D3AlertTimeline", () => ({
  AlertTimeline: () => <div data-testid="alert-timeline" />,
}));
vi.mock("@/components/motion/PageTransition", () => ({
  PageTransition: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/motion/StaggerContainer", () => ({
  StaggerContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/motion/StaggerItem", () => ({
  StaggerItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("recharts", () => ({
  AreaChart: () => <div />,
  Area: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: () => <div />,
  Bar: () => <div />,
}));

vi.mock("@/hooks/api/useDashboard", () => ({
  useDashboardSummary: () => ({
    data: {
      aggregateScore: 56,
      vendorCountsByBand: { critical: 1, high: 2, watch: 3, stable: 4 },
      activeCertInClocks: [{ vendorId: "v1", vendorName: "Acme Payments", remaining: "05:12:00" }],
      newAlertsCount: 2,
      criticalVendors: [
        { id: "v1", name: "Acme Payments", compositeScore: 21, change: -15, trigger: "Dark web credential dump", riskBand: "critical" },
      ],
      riskTrendData: [{ date: "Mar 04", score: 56, critical: 1, high: 2, watch: 3 }],
      complianceSummary: [{ regulation: "CERT-In", category: "CERT-In", score: 48, status: "non_compliant" }],
    },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/api/useVendors", () => ({
  useVendors: () => ({
    data: [
      {
        id: "v1",
        name: "Acme Payments",
        category: "Payments",
        compositeScore: 21,
        previousScore: 36,
        riskBand: "critical",
        tier: "material",
        contractExpiry: "2025-06-30",
        lastAssessed: "2024-03-04",
        dimensions: { cybersecurity: 20, regulatory: 30, operational: 40, newsLegal: 25, financialHealth: 55, dataPrivacy: 35, concentration: 45, esg: 65, fourthParty: 50 },
        triggers: ["Dark web credential dump"],
      },
    ],
    isLoading: false,
  }),
}));
vi.mock("@/hooks/api/useAlerts", () => ({
  useAlerts: () => ({
    data: [
      { id: "a1", vendorId: "v1", vendorName: "Acme Payments", severity: "critical", title: "Credential dump", description: "Detected on dark web", dimension: "Cybersecurity", timestamp: "2024-03-04T03:17:00Z", status: "new" },
    ],
    isLoading: false,
  }),
}));

import Dashboard from "@/pages/Dashboard";

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(MemoryRouter, {}, children)
    );
};

describe("Dashboard", () => {
  it("renders without crashing", () => {
    render(<Dashboard />, { wrapper: createWrapper() });
    expect(document.body).toBeTruthy();
  });

  it("renders command center heading", () => {
    render(<Dashboard />, { wrapper: createWrapper() });
    expect(screen.getByText(/Command Center/i)).toBeInTheDocument();
  });

  it("shows vendor count metrics", () => {
    render(<Dashboard />, { wrapper: createWrapper() });
    const numbers = screen.getAllByText(/\d+/);
    expect(numbers.length).toBeGreaterThan(0);
  });

  it("renders risk heatmap component", () => {
    render(<Dashboard />, { wrapper: createWrapper() });
    expect(screen.getByTestId("risk-heatmap")).toBeInTheDocument();
  });

  it("uses API summary data when available", () => {
    render(<Dashboard />, { wrapper: createWrapper() });
    expect(screen.getAllByText("Acme Payments").length).toBeGreaterThan(0);
  });
});
