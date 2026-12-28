import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { useVendors, useVendor } from "@/hooks/api/useVendors";

// Mock the API module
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

const mockVendors = [
  {
    id: "v1",
    name: "Infosys Ltd",
    tier: "material",
    compositeScore: 45,
    riskBand: "high",
  },
  {
    id: "v2",
    name: "TCS",
    tier: "significant",
    compositeScore: 78,
    riskBand: "stable",
  },
];

describe("useVendors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns vendor list on success", async () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockVendors });

    const { result } = renderHook(() => useVendors(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(2);
    expect(result.current.data?.[0].name).toBe("Infosys Ltd");
  });

  it("passes filter params to API", async () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [] });

    const { result } = renderHook(
      () => useVendors({ band: "critical" }),
      { wrapper: createWrapper() }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.get).toHaveBeenCalledWith(
      "/vendors",
      expect.objectContaining({ params: { band: "critical" } })
    );
  });

  it("returns loading state initially", () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockVendors });

    const { result } = renderHook(() => useVendors(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isLoading).toBe(true);
  });
});

describe("useVendor", () => {
  it("fetches single vendor by ID", async () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockVendors[0] });

    const { result } = renderHook(() => useVendor("v1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.id).toBe("v1");
  });

  it("does not fetch when id is empty", () => {
    const { result } = renderHook(() => useVendor(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.fetchStatus).toBe("idle");
  });
});
