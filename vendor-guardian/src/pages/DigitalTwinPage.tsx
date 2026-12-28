import { useRef, useEffect, useCallback, useState } from "react";
import {
  Zap, AlertTriangle, Shield, Activity, Play, Loader2,
  GitMerge, ChevronDown, RotateCcw, Check,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { RiskBadge } from "@/components/RiskBadge";
import type { RiskBand } from "@/data/types";
import {
  useDigitalTwinVendors,
  useDigitalTwinGraph,
  useSimulateFailure,
  type GraphData,
  type SimulationResult,
} from "@/hooks/api/useDigitalTwin";
import * as d3 from "d3";
import { chartTheme } from "@/lib/chartTheme";

// â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const severityToRiskBand: Record<string, RiskBand> = {
  CRITICAL: "critical", HIGH: "high", MEDIUM: "watch", LOW: "stable",
};

const regRiskColor = (level: string) => {
  if (level === "CRITICAL") return "text-risk-critical-foreground";
  if (level === "HIGH")     return "text-risk-high";
  if (level === "MEDIUM")   return "text-risk-watch";
  return "text-risk-stable";
};

const nodeColor = (type: string, impacted: boolean, failed: boolean) => {
  if (failed)   return chartTheme.high;
  if (impacted) return "#f97316";
  switch (type) {
    case "vendor":                return chartTheme.cyan;
    case "banking_service":       return chartTheme.primary;
    case "infrastructure":        return chartTheme.stable;
    case "regulatory_dependency": return chartTheme.watch;
    default:                      return chartTheme.mutedText;
  }
};

const nodeRadius = (type: string) => {
  switch (type) {
    case "vendor":                return 20;
    case "banking_service":       return 15;
    case "infrastructure":        return 13;
    case "regulatory_dependency": return 11;
    default:                      return 11;
  }
};

// â”€â”€ D3 Blast Radius Graph â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface BlastGraphProps {
  graphData: GraphData;
  simulation: SimulationResult | null;
  failedVendorId: string | null;
  isSimulating: boolean;
}

function BlastRadiusGraph({ graphData, simulation, failedVendorId, isSimulating }: BlastGraphProps) {
  const svgRef       = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simRef       = useRef<d3.Simulation<any, any> | null>(null);
  const nodesRef     = useRef<any[]>([]);
  const linksRef     = useRef<any[]>([]);
  const [tooltip, setTooltip] = useState<{
    name: string;
    type: string;
    id: string;
    x: number;
    y: number;
    isImpacted: boolean;
    isFailed: boolean;
  } | null>(null);

  const impactedIds = new Set<string>([
    ...(simulation?.impacted_system_ids ?? []),
    ...(simulation?.downstream_vendor_ids ?? []),
  ]);

  const drawGraph = useCallback((width: number) => {
    if (!svgRef.current || !graphData.nodes.length) return;

    const height = 480;

    // Stop any previous simulation
    // simRef.current?.stop(); // We don't want to stop it, we want to update it!

    // Initialize refs if empty (or if you want to support data changes later, handle it here)
    if (nodesRef.current.length === 0 && graphData.nodes.length > 0) {
      nodesRef.current = graphData.nodes.map((n) => ({ ...n } as any));
      linksRef.current = graphData.edges.map((e) => ({ ...e } as any));
    }

    // Only parse data if it hasn't been initialized or if the underlying graphData completely changed
    // In this app, graphData doesn't change, but we check length just in case
    const isNewData = !simRef.current;

    // â”€â”€ Defs â”€â”€
    const svg = d3.select(svgRef.current);

    if (isNewData) {
      svg.selectAll("*").remove(); // Only clear on first mount

      const defs = svg.append("defs");
      const bg = defs.append("radialGradient").attr("id", "graph-bg").attr("cx", "50%").attr("cy", "50%");
      bg.append("stop").attr("offset", "0%").attr("stop-color", chartTheme.panel).attr("stop-opacity", 0);
      bg.append("stop").attr("offset", "100%").attr("stop-color", chartTheme.panelMuted).attr("stop-opacity", 0);

      // Arrow marker
      defs.append("marker")
        .attr("id", "arrow")
        .attr("viewBox", "0 -5 10 10")
        .attr("refX", 26) // offset so it doesn't render under the target circle
        .attr("refY", 0)
        .attr("markerWidth", 5).attr("markerHeight", 5)
        .attr("orient", "auto")
        .append("path").attr("d", "M0,-4L10,0L0,4").attr("fill", chartTheme.faintText);

      defs.append("marker")
        .attr("id", "arrow-impact")
        .attr("viewBox", "0 -5 10 10")
        .attr("refX", 26)
        .attr("refY", 0)
        .attr("markerWidth", 5).attr("markerHeight", 5)
        .attr("orient", "auto")
        .append("path").attr("d", "M0,-4L10,0L0,4").attr("fill", "#f97316");

      // Background rect
      svg.append("rect").attr("class", "graph-bg").attr("fill", "url(#graph-bg)");
      // Content Group (No Zoom/Pan)
      const content = svg.append("g").attr("class", "graph-content");

      // Create layer groups in strict order inside content
      content.append("g").attr("class", "links");
      content.append("g").attr("class", "nodes");
      content.append("g").attr("class", "labels");
    }

    svg.attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
    svg.select(".graph-bg").attr("width", width).attr("height", height);

    // Only re-initialize if it's the very first time
    if (!simRef.current) {
      simRef.current = d3.forceSimulation(nodesRef.current)
        .force("link",      d3.forceLink(linksRef.current).id((d: any) => d.id).distance(50).strength(0.6))
        .force("charge",    d3.forceManyBody().strength(-150).distanceMax(400))
        .force("collision", d3.forceCollide().radius((d: any) => nodeRadius(d.type) + 20)) // smaller radius packs nodes tighter
        .alphaDecay(0.02)
        .alphaMin(0.001)
        .velocityDecay(0.45);
    }

    const forceSim = simRef.current;

    // Always update forces that depend on dimensions
    forceSim
      .force("center",    d3.forceCenter(width / 2, height / 2).strength(0.15))
      .force("x",         d3.forceX(width / 2).strength(0.08))
      .force("y",         d3.forceY(height / 2).strength(0.08));

    // â”€â”€ Links â”€â”€
    const linkG = svg.select(".links");
    const link = linkG.selectAll("line").data(linksRef.current).join("line")
      .attr("stroke", (d: any) => {
        const s = typeof d.source === "object" ? d.source.id : d.source;
        const t = typeof d.target === "object" ? d.target.id : d.target;
        if (s === failedVendorId || t === failedVendorId || impactedIds.has(s) || impactedIds.has(t))
          return "#f97316";
        return d.type === "regulatory" ? chartTheme.watch : chartTheme.faintText;
      })
      .attr("stroke-width", (d: any) => d.weight * 2)
      .attr("stroke-dasharray", (d: any) => d.type === "indirect" ? "5,4" : "none")
      .attr("opacity", (d: any) => {
        const s = typeof d.source === "object" ? d.source.id : d.source;
        const t = typeof d.target === "object" ? d.target.id : d.target;
        return (impactedIds.has(s) || impactedIds.has(t) || s === failedVendorId || t === failedVendorId) ? 0.9 : 0.7;
      })
      .attr("marker-end", (d: any) => {
        const s = typeof d.source === "object" ? d.source.id : d.source;
        const t = typeof d.target === "object" ? d.target.id : d.target;
        if (s === failedVendorId || t === failedVendorId || impactedIds.has(s) || impactedIds.has(t))
          return "url(#arrow-impact)";
        return "url(#arrow)";
      });

    // â”€â”€ Nodes â”€â”€
    const nodeG = svg.select(".nodes");
    const node = nodeG.selectAll<SVGGElement, any>("g").data(nodesRef.current).join("g")
      .style("cursor", "pointer")
      .on("mouseleave", () => setTooltip(null))
      .call(
        d3.drag<SVGGElement, any>()
          .on("start", (event, d) => {
            setTooltip(null);
            if (!event.active) forceSim.alphaTarget(0.2).restart();
            d.fx = d.x; d.fy = d.y;
          })
          .on("drag", (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on("end",  (event, d) => {
            if (!event.active) forceSim.alphaTarget(0.01).restart();
            d.fx = null; d.fy = null;
          })
      );

    // Clean up old children before redrawing content to avoid duplication on updates
    node.selectAll("*").remove();

    // Pulse ring (impacted / failed)
    node.filter((d: any) => impactedIds.has(d.id) || d.id === failedVendorId)
      .append("circle")
      .attr("r", (d: any) => nodeRadius(d.type) + 8)
      .attr("fill", "none")
      .attr("stroke", (d: any) => d.id === failedVendorId ? chartTheme.high : "#f97316")
      .attr("stroke-width", 1.5)
      .attr("opacity", 0.5)
      .style("animation", "riskPulse 2s ease-in-out infinite");

    // Main circles
    node.append("circle")
      .attr("r", (d: any) => nodeRadius(d.type))
      .attr("fill", (d: any) => nodeColor(d.type, impactedIds.has(d.id), d.id === failedVendorId))
      .attr("opacity", (d: any) => (impactedIds.has(d.id) || d.id === failedVendorId) ? 1 : 0.8)
      .attr("stroke", (d: any) => nodeColor(d.type, impactedIds.has(d.id), d.id === failedVendorId))
      .attr("stroke-width", (d: any) => d.id === failedVendorId ? 3 : 1.5)
      .on("mouseenter", function(event, d: any) {
        d3.select(this).transition().duration(200).attr("stroke-width", 3);

        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          setTooltip({
            name: d.name,
            type: d.type,
            id: d.id,
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            isImpacted: impactedIds.has(d.id),
            isFailed: d.id === failedVendorId
          });
        }
      })
      .on("mouseleave", function(_, d: any) {
        d3.select(this).transition().duration(200).attr("stroke-width", d.id === failedVendorId ? 3 : 1.5);
        setTooltip(null);
      });

    // â”€â”€ Labels (Separated Layer) â”€â”€
    const labelG = svg.select(".labels");
    const label = labelG.selectAll<SVGGElement, any>("g").data(nodesRef.current).join("g")
      .style("pointer-events", "none");

    label.selectAll("*").remove();

    // Labels with stroke for readability
    label.append("text")
      .attr("dx", (d: any) => nodeRadius(d.type) + 6)
      .attr("dy", 4)
      .attr("text-anchor", "start")
      .attr("stroke", chartTheme.panel)
      .attr("stroke-width", 4)
      .attr("stroke-linejoin", "round")
      .attr("fill", "none")
      .attr("font-size", "11px")
      .attr("font-family", "Inter, sans-serif")
      .attr("font-weight", (d: any) => (impactedIds.has(d.id) || d.id === failedVendorId) ? "700" : "500")
      .text((d: any) => d.name.length > 20 ? `${d.name.slice(0, 19)}...` : d.name);

    label.append("text")
      .attr("dx", (d: any) => nodeRadius(d.type) + 6)
      .attr("dy", 4)
      .attr("text-anchor", "start")
      .attr("fill", (d: any) => (impactedIds.has(d.id) || d.id === failedVendorId) ? chartTheme.text : chartTheme.mutedText)
      .attr("font-size", "11px")
      .attr("font-family", "Inter, sans-serif")
      .attr("font-weight", (d: any) => (impactedIds.has(d.id) || d.id === failedVendorId) ? "700" : "500")
      .text((d: any) => d.name.length > 20 ? `${d.name.slice(0, 19)}...` : d.name);

    forceSim.on("tick", () => {
      // Use actual physics coordinates so nodes don't overlap artificially at borders
      const getClamped = (d: any) => {
        return { cx: d.x, cy: d.y };
      };

      link
        .attr("x1", (d: any) => getClamped(d.source).cx)
        .attr("y1", (d: any) => getClamped(d.source).cy)
        .attr("x2", (d: any) => getClamped(d.target).cx)
        .attr("y2", (d: any) => getClamped(d.target).cy);

      node.attr("transform", (d: any) => {
        const { cx, cy } = getClamped(d);
        return `translate(${cx},${cy})`;
      });

      label.attr("transform", (d: any) => {
        const { cx, cy } = getClamped(d);
        return `translate(${cx},${cy})`;
      });
    });

  }, [graphData, simulation, failedVendorId, impactedIds]);

  // Measure container, draw, and watch for resize
  const lastWidthRef = useRef<number>(0);
  const resizeTimeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    if (!containerRef.current) return;

    // Always draw immediately when dependencies (like failedVendorId) change
    const initialWidth = containerRef.current.clientWidth || 700;
    lastWidthRef.current = initialWidth;
    drawGraph(initialWidth);

    const handleResize = () => {
      const w = containerRef.current?.clientWidth || 700;
      if (Math.abs(w - lastWidthRef.current) < 20) return; // Ignore small jitters completely
      lastWidthRef.current = w;

      // Debounce the redraw to completely eliminate resize lag
      if (resizeTimeoutRef.current) clearTimeout(resizeTimeoutRef.current);
      resizeTimeoutRef.current = setTimeout(() => {
        drawGraph(w);
      }, 100);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      if (resizeTimeoutRef.current) clearTimeout(resizeTimeoutRef.current);
    };
  }, [drawGraph]);

  return (
    <div ref={containerRef} className="relative w-full h-[480px] bg-white rounded-lg border border-border overflow-hidden">
      {isSimulating && (
        <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-20 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      <svg ref={svgRef} className="w-full h-full" style={{ background: "transparent" }} />

      {/* Rich Metadata Hover Card */}
      {tooltip && (
        <div
          className="absolute z-50 rounded-xl border border-border/50 bg-white/95 backdrop-blur-xl p-4 shadow-2xl pointer-events-none w-72 transition-opacity"
          style={{ left: tooltip.x + 20, top: tooltip.y + 20 }}
        >
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-bold text-primary uppercase tracking-widest bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
              {tooltip.type.replace("_", " ")}
            </span>
            {(tooltip.isImpacted || tooltip.isFailed) && (
              <span className="text-[10px] font-bold text-risk-critical-foreground uppercase tracking-widest bg-risk-critical-foreground/10 border border-risk-critical-foreground/20 px-2 py-0.5 rounded-md flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                {tooltip.isFailed ? "Simulated Failure" : "Impacted"}
              </span>
            )}
          </div>
          <div className="font-display font-bold text-lg text-foreground leading-tight mb-2">
            {tooltip.name}
          </div>
          <p className="text-xs text-muted-foreground font-body leading-relaxed mt-2 pt-2 border-t border-border/50">
            {tooltip.isFailed
              ? "This component is experiencing a critical outage in the current simulation, causing cascading downstream failures."
              : tooltip.isImpacted
              ? "This component is caught in the blast radius of a primary failure and is experiencing disruption."
              : "This component is operating normally and is functionally isolated from current simulated failures."}
          </p>
        </div>
      )}

      {/* Enterprise Legend */}
      <div className="absolute bottom-4 left-4 rounded-lg bg-white/95 backdrop-blur-md border border-border p-3 shadow-md flex flex-col gap-2 z-10 pointer-events-none">
        <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Graph Legend</span>
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: chartTheme.cyan}}/> <span className="text-[11px] font-body text-foreground">Vendor</span></div>
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: chartTheme.primary}}/> <span className="text-[11px] font-body text-foreground">Banking Service</span></div>
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: chartTheme.stable}}/> <span className="text-[11px] font-body text-foreground">Infrastructure</span></div>
        <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full border border-orange-500 bg-orange-500/20 animate-pulse" /> <span className="text-[11px] font-body text-orange-600 font-bold">Blast Radius</span></div>
      </div>
    </div>
  );
}

// â”€â”€ Custom Vendor Dropdown â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface VendorDropdownProps {
  vendors: { id: string; name: string; category: string; risk_band?: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
}

const bandColor: Record<string, string> = {
  critical: "bg-risk-critical-foreground",
  high:     "bg-risk-high",
  watch:    "bg-risk-watch",
  stable:   "bg-risk-stable",
};

function VendorDropdown({ vendors, value, onChange, disabled }: VendorDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = vendors.find((v) => v.id === value);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className={`
          w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl
          border text-sm font-body text-left transition-all duration-200
          ${open
            ? "border-primary/40 bg-primary/5 shadow-lg shadow-primary/5"
            : "border-border/30 bg-secondary/20 hover:border-primary/20 hover:bg-secondary/30"}
          ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
        `}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {selected ? (
            <>
              <span
                className={`h-2 w-2 rounded-full flex-shrink-0 ${bandColor[selected.risk_band ?? "stable"] ?? "bg-muted"}`}
              />
              <span className="truncate text-foreground font-medium">{selected.name}</span>
              <span className="text-muted-foreground text-xs flex-shrink-0">({selected.category})</span>
            </>
          ) : (
            <span className="text-muted-foreground">Select a vendor</span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground flex-shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 glass border border-border/40 rounded-lg shadow-2xl shadow-black/30 overflow-hidden">
          {/* Deselect option */}
          <button
            type="button"
            onClick={() => { onChange(null); setOpen(false); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground hover:bg-secondary/40 transition-colors font-body border-b border-border/20"
          >
            Select a vendor
          </button>
          <div className="max-h-64 overflow-y-auto">
            {vendors.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => { onChange(v.id); setOpen(false); }}
                className={`
                  w-full flex items-center gap-3 px-4 py-2.5 text-sm font-body transition-colors text-left
                  ${v.id === value ? "bg-primary/10 text-primary" : "text-foreground hover:bg-secondary/40"}
                `}
              >
                <span className={`h-2 w-2 rounded-full flex-shrink-0 ${bandColor[v.risk_band ?? "stable"] ?? "bg-muted"}`} />
                <span className="flex-1 truncate font-medium">{v.name}</span>
                <span className="text-muted-foreground text-xs flex-shrink-0">{v.category}</span>
                {v.id === value && <Check className="h-3.5 w-3.5 text-primary flex-shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// â”€â”€ Blast Radius Summary Panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function BlastRadiusPanel({ result }: { result: SimulationResult }) {
  const band = severityToRiskBand[result.blast_radius] ?? "watch";
  const degradationPct = parseInt(result.estimated_operational_degradation);

  return (
    <div className="space-y-3">
      {/* Header stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border/20 bg-secondary/10 p-4 text-center">
          <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-1.5">CRITICALITY SCORE</p>
          <p className="font-mono text-3xl font-black text-risk-high">{result.criticality_score}</p>
          <p className="text-[9px] text-muted-foreground mt-1">/ 100</p>
        </div>
        <div className="rounded-lg border border-border/20 bg-secondary/10 p-4 text-center">
          <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-1.5">NODES AFFECTED</p>
          <p className="font-mono text-3xl font-black text-risk-watch">{result.total_nodes_affected}</p>
          <p className="text-[9px] text-muted-foreground mt-1">{result.propagation_hops} hops</p>
        </div>
      </div>

      {/* Blast radius + degradation */}
      <div className="flex items-center justify-between rounded-lg border border-border/20 bg-secondary/10 p-4">
        <div>
          <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-1.5">BLAST RADIUS</p>
          <RiskBadge band={band} />
        </div>
        <div className="text-right">
          <p className="text-[9px] text-muted-foreground font-body mb-1">DEGRADATION</p>
          <p className="font-mono text-xl font-black text-risk-high">{result.estimated_operational_degradation}</p>
        </div>
      </div>

      {/* Degradation meter */}
      <div className="rounded-lg border border-border/20 bg-secondary/10 p-4">
        <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-2.5">OPERATIONAL IMPACT</p>
        <div className="h-2 rounded-full bg-secondary/40 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-1000"
            style={{
              width: `${Math.min(degradationPct, 100)}%`,
              background: degradationPct > 60
                ? "hsl(var(--risk-high))"
                : degradationPct > 35
                ? "hsl(var(--risk-watch))"
                : "hsl(var(--risk-stable))",
            }}
          />
        </div>
        <p className="text-[9px] text-muted-foreground mt-1.5 font-mono">
          {result.estimated_operational_degradation} estimated service degradation
        </p>
      </div>

      {/* Impacted systems */}
      {result.impacted_systems.length > 0 && (
        <div className="rounded-lg border border-border/20 bg-secondary/10 p-4">
          <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-2.5 flex items-center gap-1.5">
            <Activity className="h-3 w-3" /> IMPACTED SYSTEMS
          </p>
          <div className="space-y-1.5">
            {result.impacted_systems.map((sys) => (
              <div key={sys} className="flex items-center gap-2 text-[11px]">
                <span className="h-1.5 w-1.5 rounded-full bg-risk-high flex-shrink-0" />
                <span className="font-body text-foreground">{sys}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Downstream vendors */}
      {result.downstream_vendors.length > 0 && (
        <div className="rounded-lg border border-border/20 bg-secondary/10 p-4">
          <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-2.5">DOWNSTREAM VENDORS</p>
          <div className="flex flex-wrap gap-1.5">
            {result.downstream_vendors.map((v) => (
              <span key={v} className="text-[10px] font-body rounded-lg bg-risk-watch/10 text-risk-watch px-2 py-0.5 border border-risk-watch/20">
                {v}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Regulatory exposure */}
      <div className="rounded-lg border border-border/20 bg-secondary/10 p-4">
        <p className="text-[9px] text-muted-foreground font-body tracking-widest mb-2.5 flex items-center gap-1.5">
          <Shield className="h-3 w-3" /> REGULATORY EXPOSURE
        </p>
        <div className="space-y-2">
          {[
            { label: "CERT-In Risk",   val: result.regulatory_exposure.cert_in_risk },
            { label: "DPDP Impact",    val: result.regulatory_exposure.dpdp_impact },
            { label: "RBI Reporting",  val: result.regulatory_exposure.rbi_reporting_risk },
          ].map(({ label, val }) => (
            <div key={label} className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground font-body">{label}</span>
              <span className={`text-[10px] font-mono font-bold ${regRiskColor(val)}`}>{val}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// â”€â”€ Main Page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export default function DigitalTwinPage() {
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [simulateEnabled, setSimulateEnabled]   = useState(false);

  const { data: vendors = [], isLoading: vendorsLoading } = useDigitalTwinVendors();
  const { data: graphData, isLoading: graphLoading }       = useDigitalTwinGraph();
  const {
    data: simulation,
    isLoading: simLoading,
    isError:   simError,
  } = useSimulateFailure(selectedVendorId, simulateEnabled);

  const handleSimulate = () => {
    if (!selectedVendorId) return;
    setSimulateEnabled(false);
    setTimeout(() => setSimulateEnabled(true), 50);
  };

  const handleReset = () => setSimulateEnabled(false);
  const isLoading   = vendorsLoading || graphLoading;

  return (
    <PageTransition className="space-y-5 p-5 lg:p-7 max-w-[1600px] mx-auto">

      {/* â”€â”€ Header â”€â”€ */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="h-11 w-11 rounded-lg bg-gradient-to-br from-risk-high/15 to-risk-high/5 border border-risk-high/15 flex items-center justify-center shadow-lg shadow-risk-high/10">
            <GitMerge className="h-5 w-5 text-risk-high" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Digital Twin Simulation</h1>
            <p className="text-[12px] text-muted-foreground mt-0.5 font-body">
              Vendor failure blast radius modeling - simulate cascading impact across banking services
            </p>
          </div>
        </div>
        {simulation && (
          <button
            onClick={handleReset}
            className="flex items-center gap-2 text-xs font-body text-muted-foreground hover:text-foreground border border-border/30 hover:border-border/50 rounded-xl px-4 py-2 transition-all hover:bg-secondary/20"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Simulation
          </button>
        )}
      </div>

      {/* â”€â”€ Controls bar â”€â”€ */}
      <StaggerItem className="relative z-20">
        <Card className="border-border/30 glass-card rounded-lg">
          <CardContent className="p-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4">
              {/* Dropdown */}
              <div className="flex-1 w-full">
                <label className="text-[9px] font-body font-bold text-muted-foreground/60 tracking-widest block mb-2">
                  SELECT VENDOR TO SIMULATE FAILURE
                </label>
                <VendorDropdown
                  vendors={vendors}
                  value={selectedVendorId}
                  onChange={(id) => { setSelectedVendorId(id); setSimulateEnabled(false); }}
                  disabled={vendorsLoading}
                />
              </div>

              {/* Actions */}
              <div className="flex items-center gap-3 flex-shrink-0">
                {simulation && (
                  <div className="flex items-center gap-2 rounded-xl bg-risk-high/10 border border-risk-high/20 px-4 py-2.5">
                    <AlertTriangle className="h-4 w-4 text-risk-high" />
                    <span className="text-xs font-display font-bold text-risk-high">
                      BLAST: {simulation.blast_radius}
                    </span>
                  </div>
                )}
                <button
                  onClick={handleSimulate}
                  disabled={!selectedVendorId || simLoading}
                  className="flex items-center gap-2.5 rounded-lg bg-risk-high px-6 py-2.5 text-sm font-display font-bold text-white hover:bg-risk-high/85 disabled:opacity-40 disabled:cursor-not-allowed transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-risk-high/25 active:translate-y-0 whitespace-nowrap"
                >
                  {simLoading
                    ? <><Loader2 className="h-4 w-4 animate-spin" /> Simulating...</>
                    : <><Play  className="h-4 w-4" /> Simulate Failure</>}
                </button>
              </div>
            </div>
          </CardContent>
        </Card>
      </StaggerItem>

      {/* â”€â”€ Graph + Panel â”€â”€ */}
      <StaggerContainer className="grid gap-5 lg:grid-cols-3">
        {/* D3 Graph â€” 2/3 */}
        <StaggerItem className="lg:col-span-2">
          <Card className="border-border/30 glass-card rounded-lg overflow-hidden h-full">
            <CardHeader className="pb-2 pt-5 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold">
                <div className="h-8 w-8 rounded-xl bg-primary/10 border border-primary/10 flex items-center justify-center">
                  <Zap className="h-4 w-4 text-primary" />
                </div>
                Vendor Dependency Graph
                {graphData && (
                  <span className="ml-auto text-[10px] font-mono font-normal text-muted-foreground">
                    {graphData.nodes.length} nodes / {graphData.edges.length} edges
                    {simulation && <span className="text-risk-high ml-2">/ {simulation.total_nodes_affected} affected</span>}
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              {isLoading ? (
                <div className="h-[480px] flex items-center justify-center">
                  <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    <span className="text-sm font-body">Loading dependency graphâ€¦</span>
                  </div>
                </div>
              ) : graphData ? (
                <BlastRadiusGraph
                  graphData={graphData}
                  simulation={simulation ?? null}
                  failedVendorId={simulateEnabled && simulation ? selectedVendorId : null}
                  isSimulating={simLoading}
                />
              ) : (
                <div className="h-[480px] flex items-center justify-center text-sm text-muted-foreground font-body">
                  Could not load graph data. Ensure the backend is running.
                </div>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Blast Radius Panel â€” 1/3 */}
        <StaggerItem>
          <Card className="border-border/30 glass-card rounded-lg h-full">
            <CardHeader className="pb-2 pt-5 px-6">
              <CardTitle className="flex items-center gap-3 text-sm font-display font-bold">
                <div className="h-8 w-8 rounded-xl bg-risk-high/10 border border-risk-high/15 flex items-center justify-center">
                  <AlertTriangle className="h-4 w-4 text-risk-high" />
                </div>
                Blast Radius Analysis
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5 overflow-y-auto max-h-[580px]">
              {!simulation && !simLoading && (
                <div className="flex flex-col items-center justify-center h-52 text-center">
                  <div className="h-16 w-16 rounded-lg bg-secondary/20 border border-border/20 flex items-center justify-center mb-4">
                    <Play className="h-7 w-7 text-muted-foreground/40" />
                  </div>
            Select a vendor
                  <p className="text-[11px] text-muted-foreground/40 mt-1 font-body max-w-[160px] leading-relaxed">
                    Blast radius analysis will appear here after simulation
                  </p>
                </div>
              )}
              {simError && (
                <div className="rounded-lg border border-risk-high/20 bg-risk-high/5 p-4">
                  <p className="text-sm font-display font-bold text-risk-high">Simulation failed</p>
                  <p className="text-xs text-muted-foreground mt-1 font-body">
                    Vendor not found in the dependency graph.
                  </p>
                </div>
              )}
              {simulation && <BlastRadiusPanel result={simulation} />}
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerContainer>

      {/* â”€â”€ How it works â”€â”€ */}
      {!simulation && !simLoading && (
        <StaggerItem>
          <div className="rounded-lg border border-border/20 bg-secondary/5 p-5 flex items-start gap-4">
            <div className="h-9 w-9 rounded-xl bg-primary/10 border border-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Shield className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-sm font-display font-bold mb-1">How Digital Twin Simulation Works</p>
              <p className="text-[11px] text-muted-foreground font-body leading-relaxed">
            Select a vendor
                impact across UPI gateways, fraud detection engines, KYC APIs, and regulatory obligations using a
                NetworkX-powered directed dependency graph. Impacted nodes highlight in{" "}
                <span className="text-risk-watch font-semibold">orange</span> - the failed vendor in{" "}
                <span className="text-risk-high font-semibold">red</span>. Drag nodes to explore the graph.
              </p>
            </div>
          </div>
        </StaggerItem>
      )}

    </PageTransition>
  );
}
