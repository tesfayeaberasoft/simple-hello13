import { useEffect, useState } from "react";
import { Outlet, createFileRoute, useParams } from "@tanstack/react-router";
import { TenantProvider } from "@/context/tenant";
import { useTenant } from "@/stores/tenant";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { usePlatform } from "@/stores/platform";
import { managerToUser } from "@/lib/rules/schools";
import { LogoMark } from "@/components/brand/Logo";
import { t } from "@/i18n";
import { isTenantSwitch } from "@/lib/rules/tenant-isolation";
import { resetTenantSession } from "@/lib/session-isolation";
import { AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/$schoolSlug")({
  component: TenantLayout,
});

function TenantLayout() {
  const { schoolSlug } = useParams({ from: "/$schoolSlug" });
  const school = useTenant((s) => s.schools.find((school) => school.slug === schoolSlug));
  const setActiveSlug = useTenant((s) => s.setActiveSlug);
  const setTenantSlug = useAuth((s) => s.setTenantSlug);
  const [hydrated, setHydrated] = useState(false);
  const loadedTenant = useDb((s) => s.tenantSlug);
  const activateTenant = useDb((s) => s.activateTenant);
  const manager = usePlatform((s) => (school ? s.managers.find((m) => m.schoolId === school.id) : undefined));

  useEffect(() => setHydrated(true), []);
  useEffect(() => {
    // Moving to another school ends the previous school's session and drops its cached queue.
    if (isTenantSwitch(useAuth.getState().tenantSlug, schoolSlug)) resetTenantSession();
    setActiveSlug(schoolSlug);
    setTenantSlug(schoolSlug);
  }, [schoolSlug, setActiveSlug, setTenantSlug]);
  useEffect(() => {
    // Load only this school's records; another school's data is never visible here.
    if (school) activateTenant(school, manager ? managerToUser(manager) : undefined);
  }, [school, manager, activateTenant]);

  if (!hydrated || (school && loadedTenant !== schoolSlug)) {
    return (
      <div className="grid min-h-screen place-items-center bg-hero">
        <div className="flex flex-col items-center gap-3 text-navy-foreground">
          <LogoMark className="h-16 w-16 animate-float" />
          <p className="text-sm opacity-80">{t.shell.loadingApp}</p>
        </div>
      </div>
    );
  }

  if (!school) {
    return (
      <div className="grid min-h-screen place-items-center bg-hero p-4">
        <div className="max-w-md rounded-xl border border-black/10 bg-white p-6 text-center shadow-lift">
          <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
          <h2 className="mt-3 text-lg font-bold text-navy">{t.tenant.schoolNotFound}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{schoolSlug}</p>
        </div>
      </div>
    );
  }

  return (
    <TenantProvider slug={schoolSlug} school={school}>
      <Outlet />
    </TenantProvider>
  );
}
