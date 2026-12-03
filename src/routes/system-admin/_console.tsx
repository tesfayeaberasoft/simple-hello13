import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, School } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { usePlatform } from "@/stores/platform";
import { t } from "@/i18n";

export const Route = createFileRoute("/system-admin/_console")({
  ssr: false,
  beforeLoad: () => {
    if (!usePlatform.getState().adminToken) throw redirect({ to: "/system-admin/login" });
  },
  component: ConsoleLayout,
});

function ConsoleLayout() {
  const s = t.systemAdmin;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = () => {
    usePlatform.getState().signOut();
    queryClient.clear();
    void navigate({ to: "/system-admin/login", replace: true });
  };
  const link = "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-navy-foreground/80 hover:bg-white/10";
  return (
    <div className="min-h-svh bg-background">
      <header className="sticky top-0 z-20 bg-navy text-navy-foreground shadow">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <LogoMark className="h-9 w-9" />
          <span className="font-display font-bold">{s.title}</span>
          <nav className="ml-auto flex items-center gap-1">
            <Link to="/system-admin/dashboard" className={link} activeProps={{ className: "bg-brand text-brand-foreground" }}>
              <LayoutDashboard className="h-4 w-4" /><span className="hidden sm:inline">{s.dashboard}</span>
            </Link>
            <Link to="/system-admin/schools" className={link} activeProps={{ className: "bg-brand text-brand-foreground" }}>
              <School className="h-4 w-4" /><span className="hidden sm:inline">{s.schools}</span>
            </Link>
            <Button variant="ghost" size="sm" onClick={signOut} className="text-navy-foreground hover:bg-white/10">
              <LogOut className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">{s.signOut}</span>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6"><Outlet /></main>
    </div>
  );
}
