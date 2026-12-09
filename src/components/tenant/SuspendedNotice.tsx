import { ChairpersonStudentBoundary } from '@/context/chairperson-student';
import { workspaceAllows } from "@/lib/rules/phase3";
import { TeachingWorkspaceBoundary } from '@/context/teaching-workspace';
import { teacherWorkspaceAllows } from '@/lib/rules/teacher-registration';
import { homeRouteForRole } from "@/lib/rules/tenant-routing";
import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useTenantContext } from "@/context/tenant";
import { AppShell } from "@/components/layout/AppShell";
import { LogoMark } from "@/components/brand/Logo";
import { useCurrentUser } from "@/hooks/use-session";
import { useAuth } from "@/stores/auth";
import { t } from "@/i18n";
import { ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useHistoricalDepartments } from "@/features/historical-data/services/useHistoricalDepartments";

export function SuspendedNotice({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const pathname=useRouterState({select:s=>s.location.pathname});
  const school = useTenantContext()?.school;
  const [hydrated, setHydrated] = useState(false);
  const currentUser = useCurrentUser();
  const historyDepartments = useHistoricalDepartments();
  const historyDepartmentScope = historyDepartments.join("|");
  const hasSession = useAuth((s) => Boolean(s.userId && s.token));

  useEffect(() => setHydrated(true), []);
  useEffect(() => {
    if (hydrated && school?.status !== "suspended" && (!hasSession || !currentUser || !currentUser.active)) {
      void navigate({ to: "/$schoolSlug/login", params: { schoolSlug: slug }, replace: true });
    }
  }, [hydrated, school?.status, hasSession, currentUser, navigate, slug]);

  useEffect(()=>{if(hydrated&&currentUser&&(!workspaceAllows(currentUser.role,pathname,historyDepartments)||!teacherWorkspaceAllows(currentUser,pathname))) void navigate({to:currentUser.teacherOnly?'/$schoolSlug/education':homeRouteForRole(currentUser.role),params:{schoolSlug:slug},replace:true});},[hydrated,currentUser,pathname,navigate,slug,historyDepartmentScope]);

  if (!hydrated) {
    return (
      <div className="grid min-h-screen place-items-center bg-hero">
        <div className="flex flex-col items-center gap-3 text-navy-foreground">
          <LogoMark className="h-16 w-16 animate-float" />
          <p className="text-sm opacity-80">{t.shell.loadingApp}</p>
        </div>
      </div>
    );
  }

  if (school?.status === "suspended") {
    return (
      <div className="grid min-h-screen place-items-center bg-hero p-4">
        <div className="max-w-md rounded-xl border border-black/10 bg-white p-6 text-center shadow-lift">
          <ShieldAlert className="mx-auto h-12 w-12 text-destructive" />
          <h2 className="mt-3 text-lg font-bold text-navy">{t.tenant.suspendedTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.tenant.suspendedBody}</p>
        </div>
      </div>
    );
  }

  if (!hasSession || !currentUser || !currentUser.active) {
    return (
      <div className="grid min-h-screen place-items-center bg-hero">
        <div className="flex flex-col items-center gap-3 text-navy-foreground">
          <LogoMark className="h-16 w-16 animate-float" />
          <p className="text-sm opacity-80">{t.shell.loadingApp}</p>
        </div>
      </div>
    );
  }

  if(!workspaceAllows(currentUser.role,pathname,historyDepartments)||!teacherWorkspaceAllows(currentUser,pathname)) return null;
  return <ChairpersonStudentBoundary slug={slug}><TeachingWorkspaceBoundary slug={slug}><AppShell><Outlet /></AppShell></TeachingWorkspaceBoundary></ChairpersonStudentBoundary>;
}
