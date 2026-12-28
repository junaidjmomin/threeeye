import { useState, type FormEvent } from "react";
import { Search, Building2, ArrowUpDown, PieChart, ChevronRight, Filter, Plus, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { type RiskBand } from "@/data/types";
import { useCreateVendor, useVendors } from "@/hooks/api/useVendors";
import { RiskBadge } from "@/components/RiskBadge";
import { ScoreGauge } from "@/components/ScoreGauge";
import { VendorSunburst } from "@/components/D3VendorSunburst";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function CreateVendorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const createVendor = useCreateVendor();
  const [form, setForm] = useState({
    name: "",
    category: "",
    tier: "standard",
    contract_expiry: "",
  });

  const update = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createVendor.mutate(
      {
        name: form.name.trim(),
        category: form.category.trim(),
        tier: form.tier,
        contract_expiry: form.contract_expiry || null,
      },
      {
        onSuccess: () => {
          setForm({ name: "", category: "", tier: "standard", contract_expiry: "" });
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-lg bg-white">
        <DialogHeader>
          <DialogTitle>Add vendor</DialogTitle>
          <DialogDescription>Create a vendor record for continuous risk monitoring.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Vendor name</label>
            <Input value={form.name} onChange={(e) => update("name", e.target.value)} required placeholder="Acme Payments Pvt Ltd" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
            <Input value={form.category} onChange={(e) => update("category", e.target.value)} required placeholder="Payment processor" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Tier</label>
              <select
                value={form.tier}
                onChange={(e) => update("tier", e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="standard">Standard</option>
                <option value="significant">Significant</option>
                <option value="material">Material</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Contract expiry</label>
              <Input type="date" value={form.contract_expiry} onChange={(e) => update("contract_expiry", e.target.value)} />
            </div>
          </div>
          {createVendor.isError && (
            <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Unable to create vendor. Check the backend response and try again.</p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted">
              Cancel
            </button>
            <button type="submit" disabled={createVendor.isPending} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {createVendor.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create vendor
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function VendorRegistry() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filterBand, setFilterBand] = useState<RiskBand | "all">("all");
  const [filterTier, setFilterTier] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"score" | "name" | "change">("score");
  const [createOpen, setCreateOpen] = useState(false);

  const { data: vendors = [], isLoading, isError } = useVendors({
    search: search || undefined,
    band: filterBand === "all" ? undefined : filterBand,
    tier: filterTier === "all" ? undefined : filterTier,
  });

  const filtered = vendors
    .filter((v) => {
      if (filterBand !== "all" && v.riskBand !== filterBand) return false;
      if (search && !v.name.toLowerCase().includes(search.toLowerCase()) && !v.category.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "score") return a.compositeScore - b.compositeScore;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return (a.compositeScore - (a.previousScore ?? a.compositeScore)) - (b.compositeScore - (b.previousScore ?? b.compositeScore));
    });

  const bands: Array<{ value: RiskBand | "all"; label: string }> = [
    { value: "all", label: "All" },
    { value: "critical", label: "Critical" },
    { value: "high", label: "High" },
    { value: "watch", label: "Watch" },
    { value: "stable", label: "Stable" },
  ];
  const tiers = ["all", "material", "significant", "standard"];

  return (
    <PageTransition className="space-y-6 p-5 lg:p-8 max-w-[1600px] mx-auto">
      <CreateVendorDialog open={createOpen} onOpenChange={setCreateOpen} />
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
            <Building2 className="h-5 w-5 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Vendor Registry</h1>
              <span className="rounded-lg bg-secondary/60 px-2.5 py-1 font-mono text-xs text-muted-foreground">{vendors.length}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-display font-bold text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          Add vendor
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center glass-card rounded-lg p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search vendors..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 bg-secondary/40 border-border/30 rounded-xl h-10 focus:bg-secondary/60" />
        </div>
        <div className="flex gap-1.5 items-center">
          <Filter className="h-3.5 w-3.5 text-muted-foreground mr-1" />
          {bands.map((band) => (
            <button
              key={band.value}
              onClick={() => setFilterBand(band.value)}
              className={`rounded-xl px-3.5 py-2 text-[11px] font-display font-semibold transition-all duration-200 ${
                filterBand === band.value ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "bg-secondary/40 text-secondary-foreground hover:bg-secondary/60"
              }`}
            >
              {band.label}
            </button>
          ))}
        </div>
        <select
          value={filterTier}
          onChange={(e) => setFilterTier(e.target.value)}
          className="h-10 rounded-xl border border-border/30 bg-secondary/40 px-3 text-[11px] font-display font-semibold text-secondary-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          {tiers.map((tier) => (
            <option key={tier} value={tier}>
              {tier === "all" ? "All Tiers" : tier.charAt(0).toUpperCase() + tier.slice(1)}
            </option>
          ))}
        </select>
        <button onClick={() => setSortBy(sortBy === "score" ? "change" : sortBy === "change" ? "name" : "score")} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-display ml-auto">
          <ArrowUpDown className="h-3.5 w-3.5" />
          Sort: {sortBy}
        </button>
      </div>

      {/* Sunburst */}
      <StaggerItem>
        <Card className="border-border/40 glass-card rounded-lg">
          <CardHeader className="pb-3 pt-6 px-6">
            <CardTitle className="flex items-center gap-3 text-sm font-display font-bold tracking-tight">
              <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
                <PieChart className="h-4 w-4 text-primary" />
              </div>
              Vendor Category Sunburst
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <VendorSunburst vendors={vendors} />
          </CardContent>
        </Card>
      </StaggerItem>

      {/* Vendor Cards */}
      {isLoading && (
        <StaggerContainer className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="border-border/40 glass-card rounded-lg h-[130px] overflow-hidden">
              <CardContent className="p-5 h-full relative">
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-muted/20 to-transparent -translate-x-full animate-[scanLine_2s_ease-in-out_infinite]" />
                <div className="flex justify-between items-start relative z-10">
                  <div className="space-y-3 flex-1 pr-6">
                    <div className="h-4 w-2/3 bg-muted/60 rounded" />
                    <div className="h-3 w-1/3 bg-muted/40 rounded" />
                    <div className="flex gap-4 mt-4">
                      <div className="h-3 w-1/4 bg-muted/40 rounded" />
                      <div className="h-3 w-1/4 bg-muted/40 rounded" />
                    </div>
                  </div>
                  <div className="h-12 w-12 bg-muted/50 rounded-full shrink-0" />
                </div>
              </CardContent>
            </Card>
          ))}
        </StaggerContainer>
      )}

      {isError && (
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-6 text-sm text-risk-high font-display font-bold">Unable to load vendors from the backend.</CardContent>
        </Card>
      )}

      <StaggerContainer className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((vendor) => (
          <StaggerItem key={vendor.id}>
            <Card
              onClick={() => navigate(`/vendors/${vendor.id}`)}
              className="cursor-pointer border-border/40 glass-interactive h-full rounded-lg group hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary/5"
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-sm font-display font-bold text-foreground group-hover:text-primary transition-colors">{vendor.name}</h3>
                      <RiskBadge band={vendor.riskBand} />
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground font-body">{vendor.category}</p>
                    <div className="mt-3 flex items-center gap-4 text-[10px] text-muted-foreground">
                      <span className="font-display">Tier: <span className="text-foreground font-semibold capitalize">{vendor.tier}</span></span>
                      <span className="font-body">Contract: {vendor.contractExpiry ?? "Not set"}</span>
                    </div>
                  </div>
                  <div className="ml-3 flex flex-col items-center">
                    <ScoreGauge score={vendor.compositeScore} previousScore={vendor.previousScore ?? undefined} size="sm" />
                  </div>
                </div>
                {vendor.triggers.length > 0 && (
                  <div className="mt-4 border-t border-border/30 pt-3 flex items-center justify-between">
                    <p className="text-[10px] text-risk-high truncate flex-1 mr-2 font-body">{vendor.triggers[0]}</p>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                  </div>
                )}
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </StaggerContainer>

      {/* Empty State */}
      {!isLoading && !isError && filtered.length === 0 && (
        <StaggerItem>
          <Card className="border-dashed border-border/60 bg-transparent rounded-lg shadow-none">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="h-12 w-12 rounded-full bg-muted/50 flex items-center justify-center mb-4 border border-border/50">
                <Search className="h-5 w-5 text-muted-foreground/60" />
              </div>
              <h3 className="font-display text-[15px] font-bold text-foreground">No vendors found</h3>
              <p className="mt-2 text-[13px] text-muted-foreground max-w-sm font-body leading-relaxed">
                We couldn't find any vendors matching your current search and filter criteria. Try adjusting your filters.
              </p>
              <button
                onClick={() => { setSearch(""); setFilterBand("all"); setFilterTier("all"); }}
                className="mt-6 text-[12px] font-semibold text-primary hover:underline font-display"
              >
                Clear all filters
              </button>
            </CardContent>
          </Card>
        </StaggerItem>
      )}
    </PageTransition>
  );
}
