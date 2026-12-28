import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { useDashboardSummary } from "@/hooks/api/useDashboard";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
};

const mockSummary = {
  totalVendors: 42,
  criticalCount: 3,
  highCount: 8,
  watchCount: 15,
  stableCount: 16,
  openAlerts: 12,
  portfolioScore: 58,
  activeCertInClocks: [],
};

describe("useDashboardSummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns dashboard summary on success", async () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockSummary });

    const { result } = renderHook(() => useDashboardSummary(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.totalVendors).toBe(42);
    expect(result.current.data?.portfolioScore).toBe(58);
  });

  it("shows loading state initially", () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockSummary });

    const { result } = renderHook(() => useDashboardSummary(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isLoading).toBe(true);
  });

  it("handles API error gracefully", async () => {
    (api.get as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useDashboardSummary(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeDefined();
  });
});
