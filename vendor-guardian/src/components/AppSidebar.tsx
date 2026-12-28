import { LayoutDashboard, Building2, Bell, GitBranch, Shield, FileText, Network, Settings, GitMerge, TrendingUp, Eye, Zap } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const mainItems = [
  { title: "Command Center", url: "/dashboard", icon: LayoutDashboard },
  { title: "Vendor Registry", url: "/vendors", icon: Building2 },
  { title: "Alerts", url: "/alerts", icon: Bell, badge: 3 },
  { title: "Workflows", url: "/workflows", icon: GitBranch },
];

const complianceItems = [
  { title: "Compliance", url: "/compliance", icon: Shield },
  { title: "Reports", url: "/reports", icon: FileText },
];

const advancedItems = [
  { title: "Consortium", url: "/consortium", icon: Network },
  { title: "Digital Twin", url: "/digital-twin", icon: GitMerge },
  { title: "Risk Forecast", url: "/risk-forecast", icon: TrendingUp },
  { title: "AI Command Center", url: "/command-center", icon: Eye },
  { title: "Settings", url: "/settings", icon: Settings },
];

function NavSection({ label, items, collapsed }: { label: string; items: typeof mainItems; collapsed: boolean }) {
  const location = useLocation();
  const isActive = (path: string) => location.pathname === path || (path !== "/dashboard" && location.pathname.startsWith(path));

  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-[10px] tracking-[0.18em] text-sidebar-foreground/70 font-body font-bold mb-2 px-3">{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const active = isActive(item.url);
            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton asChild isActive={active}>
                  <NavLink
                    to={item.url}
                    end
                    className={`relative rounded-lg transition-all duration-200 group ${
                      active ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm" : "text-sidebar-foreground hover:bg-muted hover:text-foreground"
                    }`}
                    activeClassName=""
                  >
                    {active && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-primary" />
                    )}
                    <item.icon className={`h-[17px] w-[17px] ${active ? "text-primary" : "text-sidebar-foreground/70 group-hover:text-foreground"} transition-colors`} />
                    {!collapsed && (
                      <span className={`font-body text-[13px] ${active ? "font-semibold" : "font-medium"}`}>
                        {item.title}
                      </span>
                    )}
                    {!collapsed && 'badge' in item && item.badge && (
                      <span className="ml-auto rounded-full bg-risk-high/10 px-2 py-0.5 text-[10px] font-mono font-bold text-risk-high border border-risk-high/15">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="p-4 pb-6">
        <div className="flex items-center gap-3">
          {!collapsed && (
            <div>
              <h1 className="text-sm font-display font-extrabold text-foreground tracking-tight leading-none">Vendor Guardian</h1>
              <p className="text-[10px] text-sidebar-foreground/70 font-body tracking-[0.16em] mt-1 font-bold">THIRD EYE</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2">
        <NavSection label="OPERATIONS" items={mainItems} collapsed={collapsed} />
        <NavSection label="REGULATORY" items={complianceItems} collapsed={collapsed} />
        <NavSection label="ADVANCED" items={advancedItems} collapsed={collapsed} />
      </SidebarContent>

      <SidebarFooter className="p-3">
        {!collapsed && (
          <div className="rounded-lg border border-primary/15 bg-primary/5 p-3.5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-white border border-primary/15 flex items-center justify-center">
                <Zap className="h-3.5 w-3.5 text-primary" />
              </div>
              <div>
                <p className="text-[11px] font-display font-bold text-foreground">AI Engine</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 font-body">Scan: 2 min ago</p>
              </div>
            </div>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
