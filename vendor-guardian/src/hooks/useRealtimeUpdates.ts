import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { WS_URL } from "@/lib/api";

export function useRealtimeUpdates() {
  const qc = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("thirdeye_token");
    if (!token) return;

    const connect = () => {
      const ws = new WebSocket(`${WS_URL}/ws/live?token=${token}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        switch (msg.type) {
          case "vendor_score_update":
            qc.invalidateQueries({ queryKey: ["vendors"] });
            qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
            break;
          case "new_alert":
            qc.invalidateQueries({ queryKey: ["alerts"] });
            qc.invalidateQueries({ queryKey: ["dashboard-summary"] });
            break;
          case "cert_in_clock_tick":
            qc.setQueryData(["dashboard-summary"], (old: any) => {
              if (!old) return old;
              return {
                ...old,
                activeCertInClocks: old.activeCertInClocks.map((c: any) =>
                  c.vendorId === msg.vendorId ? { ...c, remaining: msg.remaining } : c
                ),
              };
            });
            break;
          case "workflow_update":
            qc.invalidateQueries({ queryKey: ["workflows"] });
            break;
        }
      };

      ws.onclose = () => {
        // Reconnect after 5s
        setTimeout(connect, 5000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      wsRef.current?.close();
    };
  }, [qc]);
}
