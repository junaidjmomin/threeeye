import { useRef, useEffect, useState } from "react";
import * as d3 from "d3";
import { dimensionLabels, type Vendor } from "@/data/types";
import { chartTheme, scoreColor } from "@/lib/chartTheme";

interface HeatmapProps {
  vendors: Vendor[];
  className?: string;
}

export function RiskHeatmap({ vendors, className }: HeatmapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; data: any } | null>(null);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = 320; // Increased height for legend
    const marginTop = 60;
    const marginRight = 10;
    const marginBottom = 40; // Space for legend
    const marginLeft = 130;

    const dimensions = Object.keys(dimensionLabels).slice(0, 7);
    const vendorData = vendors.slice(0, 8);

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svg.attr("width", width).attr("height", height);

    if (vendors.length === 0) return;

    const x = d3.scaleBand()
      .domain(vendorData.map((v) => v.name))
      .range([marginLeft, width - marginRight])
      .padding(0.08);

    const y = d3.scaleBand()
      .domain(dimensions)
      .range([marginTop, height - marginBottom])
      .padding(0.08);

    // Column headers
    svg.selectAll(".col-label")
      .data(vendorData)
      .join("text")
      .attr("class", "col-label")
      .attr("x", (d) => (x(d.name) || 0) + x.bandwidth() / 2)
      .attr("y", marginTop - 8)
      .attr("text-anchor", "end")
      .attr("transform", (d) => `rotate(-45, ${(x(d.name) || 0) + x.bandwidth() / 2}, ${marginTop - 8})`)
      .attr("fill", chartTheme.mutedText)
      .attr("font-size", "9px")
      .attr("font-family", "JetBrains Mono, monospace")
      .text((d) => d.name.split(" ").slice(0, 2).join(" "));

    // Row labels
    svg.selectAll(".row-label")
      .data(dimensions)
      .join("text")
      .attr("class", "row-label")
      .attr("x", marginLeft - 6)
      .attr("y", (d) => (y(d) || 0) + y.bandwidth() / 2)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .attr("fill", chartTheme.mutedText)
      .attr("font-size", "9px")
      .attr("font-family", "Inter, sans-serif")
      .text((d) => dimensionLabels[d]?.split(" ").slice(0, 2).join(" ") || d);

    // Cells
    const cells: Array<{ vendor: string; dimension: string; score: number; vendorName: string }> = [];
    vendorData.forEach((v) => {
      dimensions.forEach((dim) => {
        const score = v.dimensions[dim as keyof typeof v.dimensions];
        cells.push({ vendor: v.name, dimension: dim, score, vendorName: v.name });
      });
    });

    svg.selectAll(".cell")
      .data(cells)
      .join(
        enter => enter.append("rect")
          .attr("class", "cell")
          .attr("x", (d) => x(d.vendor) || 0)
          .attr("y", (d) => y(d.dimension) || 0)
          .attr("width", x.bandwidth())
          .attr("height", y.bandwidth())
          .attr("rx", 3)
          .attr("fill", (d) => scoreColor(d.score))
          .attr("opacity", 0)
          .attr("stroke", chartTheme.panel)
          .attr("stroke-width", 1)
          .call(enter => enter.transition().duration(600).delay((_, i) => i * 8).attr("opacity", 0.85)),
        update => update
          .attr("x", (d) => x(d.vendor) || 0)
          .attr("y", (d) => y(d.dimension) || 0)
          .attr("width", x.bandwidth())
          .attr("height", y.bandwidth())
          .attr("fill", (d) => scoreColor(d.score)),
        exit => exit.remove()
      )
      .style("cursor", "pointer")
      .on("mouseenter", function (event, d) {
        d3.select(this)
          .transition().duration(150)
          .attr("opacity", 1)
          .attr("stroke", chartTheme.text)
          .attr("stroke-width", 2);

        const rect = container.getBoundingClientRect();
        setTooltip({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top - 50,
          data: d,
        });
      })
      .on("mouseleave", function () {
        d3.select(this)
          .transition().duration(250)
          .attr("opacity", 0.85)
          .attr("stroke", chartTheme.panel)
          .attr("stroke-width", 1);
        setTooltip(null);
      });

    // Score labels inside cells
    svg.selectAll(".cell-label")
      .data(cells)
      .join("text")
      .attr("class", "cell-label")
      .attr("x", (d) => (x(d.vendor) || 0) + x.bandwidth() / 2)
      .attr("y", (d) => (y(d.dimension) || 0) + y.bandwidth() / 2)
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle")
      .attr("fill", chartTheme.panel)
      .attr("font-size", "9px")
      .attr("font-weight", "600")
      .attr("font-family", "JetBrains Mono, monospace")
      .attr("pointer-events", "none")
      .style("opacity", 0)
      .text((d) => d.score)
      .call(enter => enter.transition().duration(600).delay((_, i) => i * 8).style("opacity", 1));

    // Legend
    const legendG = svg.append("g")
      .attr("transform", `translate(${marginLeft}, ${height - marginBottom + 20})`);

    const legendData = [
      { label: "Critical (0-24)", color: chartTheme.critical },
      { label: "High Risk (25-49)", color: chartTheme.high },
      { label: "Watch (50-74)", color: chartTheme.watch },
      { label: "Stable (75-100)", color: chartTheme.stable }
    ];

    const legendItemWidth = 120;

    const legendItems = legendG.selectAll(".legend-item")
      .data(legendData)
      .join("g")
      .attr("class", "legend-item")
      .attr("transform", (_, i) => `translate(${i * legendItemWidth}, 0)`);

    legendItems.append("rect")
      .attr("width", 12)
      .attr("height", 12)
      .attr("rx", 3)
      .attr("fill", d => d.color);

    legendItems.append("text")
      .attr("x", 18)
      .attr("y", 9)
      .attr("font-size", "10px")
      .attr("font-family", "Inter, sans-serif")
      .attr("font-weight", "500")
      .attr("fill", chartTheme.text)
      .text(d => d.label);

  }, [vendors]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <svg ref={svgRef} />
      {vendors.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground font-body">
          No vendor dimension data available.
        </div>
      )}
      {tooltip && (
        <div
          className="absolute z-10 rounded-lg border border-border/50 bg-white/95 backdrop-blur-md p-3 shadow-xl pointer-events-none w-56 transition-opacity"
          style={{ left: tooltip.x, top: tooltip.y, transform: "translateX(-50%)" }}
        >
          <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">
            {dimensionLabels[tooltip.data.dimension] || tooltip.data.dimension}
          </div>
          <div className="font-display font-semibold text-sm text-foreground leading-tight mb-3">
            {tooltip.data.vendorName}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold font-mono" style={{ color: scoreColor(tooltip.data.score) }}>
              {tooltip.data.score}
            </span>
            <span
              className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full"
              style={{ backgroundColor: scoreColor(tooltip.data.score) + '20', color: scoreColor(tooltip.data.score) }}
            >
              {tooltip.data.score <= 24 ? "CRITICAL" : tooltip.data.score <= 49 ? "HIGH RISK" : tooltip.data.score <= 74 ? "WATCH" : "STABLE"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
