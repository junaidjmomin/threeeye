import { Clock, ShieldAlert } from "lucide-react";

interface CertInClockProps {
  vendorName: string;
  remaining: string;
  className?: string;
}

export function CertInClock({ vendorName, remaining, className }: CertInClockProps) {
  const parts = remaining.split(":");
  const hours = parseInt(parts[0]);
  const isUrgent = hours < 1;

  return (
    <div className={`relative overflow-hidden rounded-xl border ${isUrgent ? 'border-risk-critical-foreground/40 bg-risk-critical-foreground/5 shadow-[0_0_20px_rgba(220,38,38,0.15)]' : 'border-risk-high/30 bg-risk-high/5 shadow-sm'} p-5 backdrop-blur-xl transition-all duration-300 ${className}`}>

      {/* Background glow if urgent */}
      {isUrgent && (
         <div className="absolute top-0 right-0 w-32 h-32 bg-risk-critical-foreground/10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2" />
      )}

      <div className="relative z-10 flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${isUrgent ? 'bg-risk-critical-foreground/10 border border-risk-critical-foreground/20 text-risk-critical-foreground animate-pulse' : 'bg-risk-high/10 border border-risk-high/20 text-risk-high'}`}>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <span className={`block text-[11px] font-display font-bold uppercase tracking-[0.2em] ${isUrgent ? 'text-risk-critical-foreground' : 'text-risk-high'}`}>
              CERT-In Regulatory
            </span>
            <span className="text-xs text-muted-foreground font-body">6-Hour Escalation Window</span>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-end justify-between border-t border-border/50 pt-3 mt-2">
        <div className="flex flex-col">
          <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest mb-1">Target Component</span>
          <span className="text-sm text-foreground font-display font-medium truncate max-w-[180px]">{vendorName}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest mb-1 flex items-center gap-1">
            <Clock className="h-3 w-3" /> Time Remaining
          </span>
          <span className={`font-mono text-3xl font-black tracking-tight ${isUrgent ? "text-risk-critical-foreground risk-pulse drop-shadow-[0_0_8px_rgba(220,38,38,0.5)]" : "text-risk-high drop-shadow-sm"}`}>
            {remaining}
          </span>
        </div>
      </div>
    </div>
  );
}