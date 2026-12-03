import { createFileRoute, redirect } from "@tanstack/react-router";
import { LogoMark } from "@/components/brand/Logo";
import { legacyAuthedRedirectTarget } from "@/lib/rules/tenant-routing";
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";
import { t } from "@/i18n";

// Legacy non-slugged authenticated routes (/dashboard, /students, etc.) redirect cleanly to the tenant-scoped route (/baja/...).
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: ({ location }) => {
    const session = useAuth.getState();
    const tenant = useTenant.getState();
    const { target, resolvedSlug, promoteSession } = legacyAuthedRedirectTarget(
      location.pathname,
      session,
      (slug) => Boolean(tenant.getSchool(slug)),
    );
    if (promoteSession) {
      useAuth.getState().setTenantSlug(resolvedSlug);
      useTenant.getState().setActiveSlug(resolvedSlug);
    }
    throw redirect({ ...target, replace: true });
  },
  component: Splash,
});

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-hero">
      <div className="flex flex-col items-center gap-3 text-navy-foreground">
        <LogoMark className="h-16 w-16 animate-float" />
        <p className="text-sm opacity-80">{t.shell.loadingApp}</p>
      </div>
    </div>
  );
}
