import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { AnimatePresence } from "framer-motion";
import { Search, Bell, User, Command, Loader2, LogOut } from "lucide-react";
import { useRealtimeUpdates } from "./hooks/useRealtimeUpdates";
import { useCurrentUser, useLogout } from "@/hooks/api/useAuth";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import VendorRegistry from "./pages/VendorRegistry";
import VendorDetail from "./pages/VendorDetail";
import AlertsPage from "./pages/AlertsPage";
import WorkflowsPage from "./pages/WorkflowsPage";
import CompliancePage from "./pages/CompliancePage";
import ReportsPage from "./pages/ReportsPage";
import ConsortiumPage from "./pages/ConsortiumPage";
import SettingsPage from "./pages/SettingsPage";
import DigitalTwinPage from "./pages/DigitalTwinPage";
import PredictiveRiskPage from "./pages/PredictiveRiskPage";
import CommandCenterPage from "./pages/CommandCenterPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const pageTitles: Record<string, string> = {
  "/dashboard": "Command Center",
  "/vendors": "Vendor Registry",
  "/alerts": "Alerts",
  "/workflows": "Workflows",
  "/compliance": "Compliance",
  "/reports": "Reports",
  "/consortium": "Consortium",
  "/settings": "Settings",
  "/digital-twin": "Digital Twin",
  "/risk-forecast": "Risk Forecast",
  "/command-center": "Risk Command Center",
};

function AppRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/vendors" element={<VendorRegistry />} />
        <Route path="/vendors/:id" element={<VendorDetail />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/workflows" element={<WorkflowsPage />} />
        <Route path="/compliance" element={<CompliancePage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/consortium" element={<ConsortiumPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        {/* Phase 2 — Advanced AI Features */}
        <Route path="/digital-twin" element={<DigitalTwinPage />} />
        <Route path="/risk-forecast" element={<PredictiveRiskPage />} />
        {/* Phase 3 — Risk Command Center */}
        <Route path="/command-center" element={<CommandCenterPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AnimatePresence>
  );
}

function TopBar() {
  const location = useLocation();
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const basePath = "/" + location.pathname.split("/")[1];
  const title = pageTitles[basePath] || "";

  return (
    <header className="h-14 flex items-center border-b border-border bg-white/90 backdrop-blur-xl sticky top-0 z-10 shadow-sm shadow-slate-200/40">
      <SidebarTrigger className="ml-3 rounded-lg hover:bg-accent hover:text-primary" />

      {title && (
        <div className="ml-4 hidden sm:block">
          <span className="text-[10px] font-display font-bold uppercase tracking-[0.18em] text-muted-foreground">Vendor Guardian</span>
          <div className="text-sm font-display font-semibold text-foreground">{title}</div>
        </div>
      )}

      <div className="ml-auto mr-4 flex items-center gap-2">
        <button className="h-8 px-3 rounded-lg border border-border bg-muted/60 flex items-center gap-2 text-muted-foreground hover:text-foreground hover:border-primary/30 hover:bg-accent transition-all text-[11px] font-body">
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Search vendors, alerts...</span>
          <kbd className="hidden md:inline-flex h-5 items-center gap-0.5 rounded-md border border-border bg-white px-1.5 font-mono text-[9px] text-muted-foreground">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        <button className="relative h-9 w-9 rounded-lg border border-border bg-white flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-primary/30 hover:bg-accent transition-all">
          <Bell className="h-3.5 w-3.5" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-risk-high ring-2 ring-white" />
        </button>

        <div className="h-6 w-px bg-border mx-1" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center hover:bg-primary/15 transition-all">
              <User className="h-3.5 w-3.5 text-primary" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 rounded-lg">
            <DropdownMenuLabel>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {user?.full_name || "Vendor Guardian User"}
                </p>
                <p className="truncate text-xs font-normal text-muted-foreground">{user?.email}</p>
                <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  {user?.role || "authenticated"}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout} className="gap-2 text-risk-high focus:text-risk-high">
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function AppShell() {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <TopBar />
          <main className="flex-1 overflow-auto">
            <AppRoutes />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useRealtimeUpdates();
  return <>{children}</>;
}

function ProtectedApp({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const hasToken = !!localStorage.getItem("thirdeye_token");
  const { isLoading, isError, data: user } = useCurrentUser();

  if (!hasToken) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <div className="flex items-center gap-3 rounded-lg border border-border bg-white px-5 py-4 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span className="text-sm font-medium">Restoring secure session...</span>
        </div>
      </div>
    );
  }

  if (isError || !user) {
    localStorage.removeItem("thirdeye_token");
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}

function RootRouter() {
  const location = useLocation();

  if (location.pathname === "/") {
    return <LandingPage />;
  }

  if (location.pathname === "/login") {
    return <LoginPage />;
  }

  return (
    <ErrorBoundary>
      <ProtectedApp>
        <RealtimeProvider>
          <AppShell />
        </RealtimeProvider>
      </ProtectedApp>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={0}>
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <RootRouter />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
