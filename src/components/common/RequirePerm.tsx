import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-session";
import { useScopedPath } from "@/hooks/use-scoped-path";
import { can, type Permission } from "@/lib/permissions";
import { hasTeachingResponsibility, teacherPermissionAllowed } from '@/lib/rules/teacher-registration';
import { useDb } from '@/stores/db';
import { useAuth } from '@/stores/auth';
import { t } from "@/i18n";

/** Renders children only when the signed-in role has one of the permissions. */
export function RequirePerm({ perm, children }: { perm: Permission | Permission[]; children: ReactNode }) {
  const user = useCurrentUser();
  const scope = useScopedPath();
  const perms = Array.isArray(perm) ? perm : [perm];
  const teachers = useDb(s => s.teachers);
  const tenantId = useDb(s => s.tenantId);
  const slug = useAuth(s => s.tenantSlug);
  if (perms.some(p => teacherPermissionAllowed(user, p) || (p === 'education.view' && user?.role === 'student' && hasTeachingResponsibility(user, teachers, tenantId, slug)))) return <>{children}</>;
  return (
    <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-2xl border bg-card p-8 text-center shadow-card">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-destructive/12 text-destructive">
        <ShieldOff className="h-6 w-6" />
      </span>
      <h2 className="text-lg font-semibold">{t.shell.forbiddenTitle}</h2>
      <p className="text-sm text-muted-foreground">{t.shell.forbiddenBody}</p>
      <Button asChild className="tap mt-2">
        <Link to={scope("/dashboard") as "/dashboard"}>{t.shell.goDashboard}</Link>
      </Button>
    </div>
  );
}
