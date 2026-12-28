import { useState, useCallback, useEffect, type FormEvent } from "react";
import { GitBranch, Clock, User, FileText, GripVertical, Plus, MoreHorizontal, AlertTriangle, Loader2, Save } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { type WorkflowItem } from "@/data/types";
import { useCreateWorkflow, useUpdateWorkflow, useWorkflow, useWorkflows } from "@/hooks/api/useWorkflows";
import { useVendors } from "@/hooks/api/useVendors";
import { PageTransition } from "@/components/motion/PageTransition";
import { StaggerContainer } from "@/components/motion/StaggerContainer";
import { StaggerItem } from "@/components/motion/StaggerItem";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";

type ColumnKey = "open" | "in_progress" | "pending_review" | "resolved";

const statusColumns: Array<{ key: ColumnKey; label: string; dotColor: string; borderColor: string }> = [
  { key: "open", label: "Open", dotColor: "bg-risk-watch", borderColor: "border-l-risk-watch" },
  { key: "in_progress", label: "In Progress", dotColor: "bg-primary", borderColor: "border-l-primary" },
  { key: "pending_review", label: "Pending Review", dotColor: "bg-rbi", borderColor: "border-l-rbi" },
  { key: "resolved", label: "Resolved", dotColor: "bg-risk-stable", borderColor: "border-l-risk-stable" },
];

const priorityColors: Record<string, string> = {
  critical: "bg-risk-critical text-risk-critical-foreground border border-risk-critical-foreground/30",
  high: "bg-risk-high/10 text-risk-high",
  medium: "bg-risk-watch/10 text-risk-watch",
  low: "bg-secondary text-secondary-foreground",
};

const priorityDots: Record<string, string> = {
  critical: "bg-risk-high",
  high: "bg-orange-500",
  medium: "bg-risk-watch",
  low: "bg-risk-stable",
};

interface KanbanCardProps {
  item: WorkflowItem;
  colKey: ColumnKey;
  onDragStart: (e: React.DragEvent, itemId: string) => void;
  onNavigate: (vendorId: string) => void;
  onOpen: (workflowId: string) => void;
}

import { forwardRef } from "react";

const KanbanCard = forwardRef<HTMLDivElement, KanbanCardProps>(({ item, colKey, onDragStart, onNavigate, onOpen }, ref) => {
  const isOverdue = item.dueDate ? new Date(item.dueDate) < new Date() : false;
  const col = statusColumns.find(c => c.key === colKey)!;

  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2 }}
    >
      <Card
        draggable
        onClick={() => onOpen(item.id)}
        onDragStart={(e) => onDragStart(e, item.id)}
        className={`border-l-[3px] ${col.borderColor} border-border/40 glass-interactive cursor-grab active:cursor-grabbing rounded-xl group hover:-translate-y-0.5 hover:shadow-lg`}
      >
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 flex-1 min-w-0">
              <GripVertical className="h-4 w-4 text-muted-foreground/30 mt-0.5 flex-shrink-0 group-hover:text-muted-foreground transition-colors" />
              <p
                className="text-xs font-display font-semibold text-foreground leading-snug group-hover:text-primary transition-colors cursor-pointer"
                onClick={(e) => { e.stopPropagation(); onNavigate(item.vendorId); }}
              >
                {item.title}
              </p>
            </div>
            <span className={`inline-flex items-center gap-1.5 shrink-0 rounded-lg px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${priorityColors[item.priority]}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${priorityDots[item.priority] ?? "bg-muted-foreground"}`} />
              {item.priority}
            </span>
          </div>

          <p
            className="mt-2 text-[11px] text-primary font-display font-medium cursor-pointer hover:underline ml-6"
            onClick={(e) => { e.stopPropagation(); onNavigate(item.vendorId); }}
          >
            {item.vendorName}
          </p>

          <div className="mt-3 ml-6 space-y-1.5 text-[10px] text-muted-foreground font-body">
            <div className="flex items-center gap-1.5">
              <User className="h-2.5 w-2.5" />
              <span className="font-display font-medium">{item.assignedTo ?? "Unassigned"}</span>
              <span className="text-muted-foreground/40">•</span>
              <span className="text-muted-foreground/60">{item.assignedRole}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className={`h-2.5 w-2.5 ${isOverdue && colKey !== "resolved" ? "text-risk-high" : ""}`} />
              <span className={isOverdue && colKey !== "resolved" ? "text-risk-high font-bold" : ""}>
                {isOverdue && colKey !== "resolved" ? "Overdue: " : "Due: "}
                {item.dueDate ? new Date(item.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "Not set"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <FileText className="h-2.5 w-2.5" />
              <span className="font-mono">{item.auditTrailId}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
});

function CreateWorkflowDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: vendors = [] } = useVendors();
  const createWorkflow = useCreateWorkflow();
  const [form, setForm] = useState({
    vendorId: "",
    title: "",
    priority: "medium",
    assignedTo: "",
    assignedRole: "",
    dueDate: "",
  });

  useEffect(() => {
    if (!form.vendorId && vendors.length > 0) {
      setForm((prev) => ({ ...prev, vendorId: vendors[0].id }));
    }
  }, [vendors, form.vendorId]);

  const setValue = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    createWorkflow.mutate(
      {
        vendorId: form.vendorId,
        title: form.title.trim(),
        priority: form.priority,
        assignedTo: form.assignedTo || null,
        assignedRole: form.assignedRole || null,
        dueDate: form.dueDate || null,
      },
      {
        onSuccess: () => {
          setForm((prev) => ({ ...prev, title: "", assignedTo: "", assignedRole: "", dueDate: "" }));
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-lg bg-white">
        <DialogHeader>
          <DialogTitle>Create workflow task</DialogTitle>
          <DialogDescription>Open a mitigation workflow against a monitored vendor.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Vendor</label>
            <select value={form.vendorId} onChange={(e) => setValue("vendorId", e.target.value)} required className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Task title</label>
            <Input value={form.title} onChange={(e) => setValue("title", e.target.value)} required placeholder="Request remediation evidence" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Priority</label>
              <select value={form.priority} onChange={(e) => setValue("priority", e.target.value)} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Due date</label>
              <Input type="date" value={form.dueDate} onChange={(e) => setValue("dueDate", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Assigned to</label>
              <Input value={form.assignedTo} onChange={(e) => setValue("assignedTo", e.target.value)} placeholder="Risk analyst" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Assigned role</label>
              <Input value={form.assignedRole} onChange={(e) => setValue("assignedRole", e.target.value)} placeholder="CISO" />
            </div>
          </div>
          {createWorkflow.isError && <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Unable to create workflow.</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted">Cancel</button>
            <button type="submit" disabled={createWorkflow.isPending || !form.vendorId} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {createWorkflow.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create task
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function WorkflowDetailSheet({ workflowId, open, onOpenChange }: { workflowId: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: workflow, isLoading } = useWorkflow(workflowId);
  const updateWorkflow = useUpdateWorkflow();
  const [form, setForm] = useState({ status: "open", assignedTo: "", resolution: "" });

  useEffect(() => {
    if (!workflow) return;
    setForm({
      status: workflow.status,
      assignedTo: workflow.assignedTo ?? "",
      resolution: workflow.resolution ?? "",
    });
  }, [workflow]);

  const save = () => {
    if (!workflowId) return;
    updateWorkflow.mutate({
      id: workflowId,
      status: form.status,
      assignedTo: form.assignedTo || null,
      resolution: form.resolution || undefined,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto bg-white sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Workflow detail</SheetTitle>
          <SheetDescription>Update ownership, status, and resolution notes.</SheetDescription>
        </SheetHeader>
        {isLoading && <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading workflow...</div>}
        {workflow && (
          <div className="mt-6 space-y-5">
            <div className="rounded-lg border border-border bg-muted/20 p-4">
              <h3 className="font-display text-lg font-bold text-foreground">{workflow.title}</h3>
              <p className="mt-1 text-sm text-primary">{workflow.vendorName}</p>
              <div className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                <span>Priority: <strong className="text-foreground">{workflow.priority}</strong></span>
                <span>Audit: <strong className="text-foreground">{workflow.auditTrailId}</strong></span>
                <span>Created: <strong className="text-foreground">{new Date(workflow.createdAt).toLocaleDateString("en-IN")}</strong></span>
                <span>Due: <strong className="text-foreground">{workflow.dueDate ? new Date(workflow.dueDate).toLocaleDateString("en-IN") : "Not set"}</strong></span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Status</label>
                <select value={form.status} onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm">
                  {statusColumns.map((col) => <option key={col.key} value={col.key}>{col.label}</option>)}
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Assigned to</label>
                <Input value={form.assignedTo} onChange={(e) => setForm((prev) => ({ ...prev, assignedTo: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Resolution note</label>
              <textarea value={form.resolution} onChange={(e) => setForm((prev) => ({ ...prev, resolution: e.target.value }))} className="min-h-28 w-full rounded-md border border-input bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" placeholder="Evidence received, compensating controls verified..." />
            </div>
            <button onClick={save} disabled={updateWorkflow.isPending} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {updateWorkflow.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save workflow
            </button>
            {updateWorkflow.isSuccess && <p className="rounded-lg bg-risk-stable/10 px-3 py-2 text-xs text-risk-stable">Workflow updated.</p>}
            {updateWorkflow.isError && <p className="rounded-lg bg-risk-high/5 px-3 py-2 text-xs text-risk-high">Workflow update failed.</p>}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function WorkflowsPage() {
  const navigate = useNavigate();
  const { data: workflowItems = [], isLoading, isError } = useWorkflows();
  const updateWorkflow = useUpdateWorkflow();
  const [items, setItems] = useState<WorkflowItem[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ColumnKey | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);

  useEffect(() => {
    setItems(workflowItems);
  }, [workflowItems]);

  const handleDragStart = useCallback((e: React.DragEvent, itemId: string) => {
    setDraggedId(itemId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", itemId);
    if (e.currentTarget instanceof HTMLElement) e.currentTarget.style.opacity = "0.5";
  }, []);

  const handleDragEnd = useCallback((e: React.DragEvent) => {
    if (e.currentTarget instanceof HTMLElement) e.currentTarget.style.opacity = "1";
    setDraggedId(null);
    setDragOverCol(null);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, colKey: ColumnKey) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverCol(colKey);
  }, []);

  const handleDragLeave = useCallback(() => setDragOverCol(null), []);

  const handleDrop = useCallback((e: React.DragEvent, targetCol: ColumnKey) => {
    e.preventDefault();
    const itemId = e.dataTransfer.getData("text/plain");
    if (!itemId) return;
    const previousItems = items;
    setItems(prev => prev.map(item => item.id === itemId ? { ...item, status: targetCol } : item));
    updateWorkflow.mutate(
      { id: itemId, status: targetCol },
      { onError: () => setItems(previousItems) }
    );
    setDraggedId(null);
    setDragOverCol(null);
  }, [items, updateWorkflow]);

  const totalTasks = items.length;
  const criticalTasks = items.filter(i => i.priority === "critical").length;
  const overdueTasks = items.filter(i => i.dueDate && new Date(i.dueDate) < new Date() && i.status !== "resolved").length;

  return (
    <PageTransition className="space-y-6 p-5 lg:p-8 max-w-[1800px] mx-auto">
      <CreateWorkflowDialog open={createOpen} onOpenChange={setCreateOpen} />
      <WorkflowDetailSheet workflowId={selectedWorkflowId} open={!!selectedWorkflowId} onOpenChange={(open) => !open && setSelectedWorkflowId(null)} />
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
            <GitBranch className="h-5 w-5 text-primary" />
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">Workflow Engine</h1>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card">
            <span className="font-mono text-xs text-foreground font-bold">{totalTasks}</span>
            <span className="text-[10px] text-muted-foreground font-display">total</span>
          </div>
          {criticalTasks > 0 && (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-risk-high/5 border border-risk-high/20">
              <AlertTriangle className="h-3 w-3 text-risk-high" />
              <span className="font-mono text-xs text-risk-high font-bold">{criticalTasks}</span>
              <span className="text-[10px] text-risk-high font-display">critical</span>
            </div>
          )}
          {overdueTasks > 0 && (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-risk-critical-foreground/5 border border-risk-critical-foreground/20">
              <Clock className="h-3 w-3 text-risk-critical-foreground" />
              <span className="font-mono text-xs text-risk-critical-foreground font-bold">{overdueTasks}</span>
              <span className="text-[10px] text-risk-critical-foreground font-display">overdue</span>
            </div>
          )}
        </div>
      </div>

      {/* Kanban Board */}
      {isLoading && (
        <Card className="border-border/40 glass-card rounded-lg">
          <CardContent className="p-6 text-sm text-muted-foreground font-body">Loading workflows from the API...</CardContent>
        </Card>
      )}

      {isError && (
        <Card className="border-risk-high/20 bg-risk-high/5 rounded-lg">
          <CardContent className="p-6 text-sm text-risk-high font-display font-bold">Unable to load workflows from the backend.</CardContent>
        </Card>
      )}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4" onDragEnd={handleDragEnd}>
        {statusColumns.map((col) => {
          const colItems = items.filter((w) => w.status === col.key);
          const isOver = dragOverCol === col.key;

          return (
            <StaggerItem key={col.key}>
              <div
                className={`rounded-lg border transition-all duration-200 ${
                  isOver ? "border-primary/30 bg-primary/5 shadow-lg shadow-primary/10" : "border-border/20 bg-card/10"
                } p-4 min-h-[300px]`}
                onDragOver={(e) => handleDragOver(e, col.key)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, col.key)}
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className={`h-2.5 w-2.5 rounded-full ${col.dotColor}`} />
                    <h2 className="text-[11px] font-display font-bold uppercase tracking-[0.15em] text-muted-foreground">{col.label}</h2>
                    <span className="rounded-full bg-secondary/40 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{colItems.length}</span>
                  </div>
                  <button onClick={() => setCreateOpen(true)} className="h-6 w-6 rounded-lg hover:bg-secondary/40 flex items-center justify-center transition-colors">
                    <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>

                <div className="space-y-3">
                  <AnimatePresence mode="popLayout">
                    {colItems.map((item) => (
                      <KanbanCard key={item.id} item={item} colKey={col.key} onDragStart={handleDragStart} onNavigate={(vendorId) => navigate(`/vendors/${vendorId}`)} onOpen={setSelectedWorkflowId} />
                    ))}
                  </AnimatePresence>

                  {colItems.length === 0 && !isOver && (
                    <div className="rounded-xl border border-dashed border-border/30 py-10 text-center">
                      <p className="text-[11px] text-muted-foreground/60 font-display">Drop items here</p>
                    </div>
                  )}

                  {isOver && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 60 }} className="rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 flex items-center justify-center">
                      <p className="text-[11px] text-primary font-display font-semibold">Drop here</p>
                    </motion.div>
                  )}
                </div>

                <button onClick={() => setCreateOpen(true)} className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/30 py-2.5 text-[11px] text-muted-foreground font-display hover:border-primary/30 hover:text-primary hover:bg-primary/5 transition-all">
                  <Plus className="h-3 w-3" /> Add task
                </button>
              </div>
            </StaggerItem>
          );
        })}
      </div>
    </PageTransition>
  );
}
