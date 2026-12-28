import { useRef, useEffect, useState } from "react";
import * as d3 from "d3";
import type { Alert } from "@/data/types";
import { chartTheme, riskFillColors } from "@/lib/chartTheme";

interface TimelineProps {
  alerts: Alert[];
  className?: string;
}

const severityColors: Record<string, string> = {
  critical: riskFillColors.critical,
  high: riskFillColors.high,
  watch: riskFillColors.watch,
  stable: riskFillColors.stable,
};

const severityRadius: Record<string, number> = {
  critical: 8,
  high: 6,
  watch: 5,
  stable: 4,
};

export function AlertTimeline({ alerts, className }: TimelineProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; lines: string[] } | null>(null);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = 300;
    const margin = { top: 30, right: 20, bottom: 40, left: 20 };

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svg.attr("width", width).attr("height", height);

    const timelineEvents = alerts
      .map((alert) => ({
        id: alert.id,
        timestamp: new Date(alert.timestamp),
        severity: alert.severity,
        title: alert.title,
        vendor: alert.vendorName,
        dimension: alert.dimension ?? "Uncategorized",
        status: alert.status,
      }))
      .filter((event) => !Number.isNaN(event.timestamp.getTime()))
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    if (timelineEvents.length === 0) return;

    const timeExtent = d3.extent(timelineEvents, (d) => d.timestamp) as [Date, Date];

    const x = d3.scaleTime()
      .domain(timeExtent)
      .range([margin.left, width - margin.right]);

    const lanes = ["critical", "high", "watch", "stable"];
    const y = d3.scaleBand()
      .domain(lanes)
      .range([margin.top, height - margin.bottom])
      .padding(0.3);

    svg.selectAll("rect.lane")
      .data(lanes)
      .join("rect")
      .attr("class", "lane")
      .attr("x", margin.left)
      .attr("y", (d) => y(d) || 0)
      .attr("width", width - margin.left - margin.right)
      .attr("height", y.bandwidth())
      .attr("fill", (_, i) => i % 2 === 0 ? chartTheme.panelMuted : chartTheme.panel)
      .attr("rx", 3);

    svg.selectAll("text.lane-label")
      .data(lanes)
      .join("text")
      .attr("class", "lane-label")
      .attr("x", margin.left + 4)
      .attr("y", (d) => (y(d) || 0) + 12)
      .attr("fill", (d) => severityColors[d])
      .attr("font-size", "8px")
      .attr("font-weight", "600")
      .attr("font-family", "JetBrains Mono, monospace")
      .attr("opacity", 0.6)
      .text((d) => d.toUpperCase());

    const xAxis = d3.axisBottom(x)
      .ticks(6)
      .tickFormat(d3.timeFormat("%b %d") as any);

    svg.append("g")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(xAxis)
      .selectAll("text")
      .attr("fill", chartTheme.mutedText)
      .attr("font-size", "9px")
      .attr("font-family", "JetBrains Mono, monospace");

    svg.selectAll(".domain, .tick line").attr("stroke", chartTheme.border);

    svg.append("line")
      .attr("x1", margin.left)
      .attr("x2", width - margin.right)
      .attr("y1", height - margin.bottom)
      .attr("y2", height - margin.bottom)
      .attr("stroke", chartTheme.border)
      .attr("stroke-width", 1);

    svg.selectAll("line.drop")
      .data(timelineEvents)
      .join("line")
      .attr("class", "drop")
      .attr("x1", (d) => x(d.timestamp))
      .attr("x2", (d) => x(d.timestamp))
      .attr("y1", (d) => (y(d.severity) || 0) + y.bandwidth() / 2)
      .attr("y2", height - margin.bottom)
      .attr("stroke", (d) => severityColors[d.severity] ?? chartTheme.mutedText)
      .attr("stroke-width", 0.5)
      .attr("stroke-dasharray", "2,2")
      .attr("opacity", 0.3);

    svg.selectAll("circle.event")
      .data(timelineEvents)
      .join("circle")
      .attr("class", "event")
      .attr("cx", (d) => x(d.timestamp))
      .attr("cy", (d) => (y(d.severity) || 0) + y.bandwidth() / 2)
      .attr("r", (d) => severityRadius[d.severity] ?? 4)
      .attr("fill", (d) => severityColors[d.severity] ?? chartTheme.mutedText)
      .attr("opacity", (d) => d.status === "resolved" ? 0.5 : 0.9)
      .attr("stroke", (d) => d.status !== "resolved" ? chartTheme.panel : "none")
      .attr("stroke-width", (d) => d.status !== "resolved" ? 2 : 0)
      .style("cursor", "pointer")
      .on("mouseenter", function (event: any, d) {
        d3.select(this)
          .transition().duration(150)
          .attr("r", (severityRadius[d.severity] ?? 4) + 3)
          .attr("opacity", 1);
        const rect = container.getBoundingClientRect();
        setTooltip({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top - 70,
          lines: [
            d.title,
            `Vendor: ${d.vendor}`,
            `Dimension: ${d.dimension}`,
            `Severity: ${d.severity.toUpperCase()}`,
            `Status: ${d.status}`,
            d.timestamp.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }),
          ],
        });
      })
      .on("mouseleave", function (_, d) {
        d3.select(this)
          .transition().duration(150)
          .attr("r", severityRadius[d.severity] ?? 4)
          .attr("opacity", d.status === "resolved" ? 0.5 : 0.9);
        setTooltip(null);
      });

    const activeEvents = timelineEvents.filter((event) => event.status !== "resolved");
    if (activeEvents.length > 0) {
      svg.selectAll("circle.pulse")
        .data(activeEvents)
        .join("circle")
        .attr("class", "pulse")
        .attr("cx", (d) => x(d.timestamp))
        .attr("cy", (d) => (y(d.severity) || 0) + y.bandwidth() / 2)
        .attr("r", (d) => severityRadius[d.severity] ?? 4)
        .attr("fill", "none")
        .attr("stroke", (d) => severityColors[d.severity] ?? chartTheme.mutedText)
        .attr("stroke-width", 1.5)
        .attr("pointer-events", "none")
        .each(function () {
          const circle = d3.select(this);
          function pulse() {
            circle
              .attr("r", 6)
              .attr("opacity", 0.8)
              .transition().duration(1500).ease(d3.easeSinOut)
              .attr("r", 20)
              .attr("opacity", 0)
              .on("end", pulse);
          }
          pulse();
        });
    }

    const now = new Date();
    if (now >= timeExtent[0] && now <= timeExtent[1]) {
      svg.append("line")
        .attr("x1", x(now))
        .attr("x2", x(now))
        .attr("y1", margin.top - 5)
        .attr("y2", height - margin.bottom)
        .attr("stroke", chartTheme.cyan)
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "4,3");

      svg.append("text")
        .attr("x", x(now))
        .attr("y", margin.top - 8)
        .attr("text-anchor", "middle")
        .attr("fill", chartTheme.cyan)
        .attr("font-size", "8px")
        .attr("font-weight", "600")
        .attr("font-family", "JetBrains Mono, monospace")
        .text("NOW");
    }
  }, [alerts]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <svg ref={svgRef} />
      {alerts.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground font-body">
          No alert history available.
        </div>
      )}
      {tooltip && (
        <div
          className="absolute z-10 rounded border border-border bg-card px-2.5 py-2 shadow-lg pointer-events-none"
          style={{ left: tooltip.x, top: tooltip.y, transform: "translateX(-50%)" }}
        >
          {tooltip.lines.map((line, i) => (
            <p key={i} className={`text-[10px] font-mono ${i === 0 ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
