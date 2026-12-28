import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { useRealtimeUpdates } from "@/hooks/useRealtimeUpdates";

// Mock WebSocket
class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readyState = WebSocket.OPEN;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  close() {
    this.readyState = WebSocket.CLOSED;
    MockWebSocket.instances = MockWebSocket.instances.filter((ws) => ws !== this);
  }

  simulateMessage(data: object) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  }
}

vi.mock("@/lib/api", () => ({
  WS_URL: "ws://localhost:8000",
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
};

describe("useRealtimeUpdates", () => {
  let originalWebSocket: typeof WebSocket;

  beforeEach(() => {
    MockWebSocket.instances = [];
    originalWebSocket = window.WebSocket;
    window.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    localStorage.setItem("thirdeye_token", "test-token");
  });

  afterEach(() => {
    window.WebSocket = originalWebSocket;
    localStorage.removeItem("thirdeye_token");
    vi.clearAllMocks();
  });

  it("connects to WebSocket when token is present", () => {
    renderHook(() => useRealtimeUpdates(), {
      wrapper: createWrapper(),
    });

    expect(MockWebSocket.instances.length).toBe(1);
    expect(MockWebSocket.instances[0].url).toContain("ws://localhost:8000/ws/live");
    expect(MockWebSocket.instances[0].url).toContain("token=test-token");
  });

  it("does not connect when no token", () => {
    localStorage.removeItem("thirdeye_token");

    renderHook(() => useRealtimeUpdates(), {
      wrapper: createWrapper(),
    });

    expect(MockWebSocket.instances.length).toBe(0);
  });

  it("closes WebSocket on unmount", () => {
    const { unmount } = renderHook(() => useRealtimeUpdates(), {
      wrapper: createWrapper(),
    });

    expect(MockWebSocket.instances.length).toBe(1);
    unmount();
    expect(MockWebSocket.instances.length).toBe(0);
  });
});
