import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Loader2, ShieldCheck } from "lucide-react";
import { useLogin } from "@/hooks/api/useAuth";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const login = useLogin();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(
      { email, password },
      {
        onSuccess: () => navigate("/dashboard"),
      }
    );
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-lg border border-border bg-white shadow-xl shadow-slate-200/60 md:grid-cols-[1fr_420px]">
        <div className="hidden bg-primary/5 p-10 md:flex md:flex-col md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Eye className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-lg font-display font-extrabold text-foreground">Vendor Guardian</p>
                <p className="text-xs font-display font-bold tracking-[0.18em] text-muted-foreground">THIRD EYE</p>
              </div>
            </div>
            <div className="mt-16 max-w-sm">
              <h1 className="text-3xl font-display font-extrabold tracking-tight text-foreground">
                Third-party risk monitoring for Indian financial institutions.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Track vendors, alerts, compliance clocks, and audit-ready workflows from one calm command center.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-primary/15 bg-white p-3 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-risk-stable" />
            Portfolio prototype, not compliance certified
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-8">
          <div className="mb-8">
            <div className="flex items-center gap-2 md:hidden">
              <Eye className="h-7 w-7 text-primary" />
              <span className="text-xl font-display font-bold text-foreground">Vendor Guardian</span>
            </div>
            <h2 className="mt-4 text-2xl font-display font-extrabold text-foreground">Sign in</h2>
            <p className="mt-1 text-sm text-muted-foreground">Local prototype. Sign-in requires the demo backend.</p>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
              Email
            </label>
            <input
              type="text"
              inputMode="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-white border border-input text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              placeholder="admin@thirdeye.io"
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
              Password
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-white border border-input text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              placeholder="Enter password"
              required
            />
          </div>

          {login.isError && (
            <p className="text-xs text-risk-high">
              Invalid credentials. Try admin@thirdeye.io / thirdeye_admin
            </p>
          )}

          <button
            type="submit"
            disabled={login.isPending}
            className="w-full h-10 rounded-lg bg-primary text-primary-foreground font-display font-bold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {login.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Sign In"
            )}
          </button>
          <p className="rounded-lg bg-muted px-3 py-2 text-center text-[11px] text-muted-foreground">
            Demo: admin@thirdeye.io / thirdeye_admin
          </p>
        </form>
      </div>
    </div>
  );
}
