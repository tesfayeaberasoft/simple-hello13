import { Link } from "@tanstack/react-router";
import { Briefcase, ArrowRight } from "lucide-react";
import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { Panel } from "@/components/common/Panel";
import { DateText } from "@/components/common/DateText";
import { Button } from "@/components/ui/button";
import { useScopedPath } from "@/hooks/use-scoped-path";
import { useMyLeadership } from "./use-my-leadership";
import { useCurrentUser } from "@/hooks/use-session";
import { useAuth } from "@/stores/auth";
import { activeTeachingResponsibilities } from "@/lib/rules/teacher-registration";

/** Summary only: management happens on the separate department dashboard. */
export function StudentLeadershipCard() {
  const { active } = useMyLeadership();
  const departments = useDb((s) => s.departments);
  const scope = useScopedPath();
  const L = t.studentLeadership;
  const user = useCurrentUser();
  const teachers = useDb((s) => s.teachers);
  const tenantId = useDb((s) => s.tenantId);
  const slug = useAuth((s) => s.tenantSlug);
  const teaching = activeTeachingResponsibilities(user, teachers, tenantId, slug);
  if (!active.length && !teaching.length) return null;
  return (
    <Panel title={L.myLeadership} description={L.leadershipHint}>
      <ul className="grid min-w-0 gap-3 md:grid-cols-2">
        {active.map((h) => {
          const dept = departments.find((d) => d.id === h.departmentId);
          return (
            <li key={h.id} className="min-w-0 rounded-2xl border bg-background p-4">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-deep"><Briefcase className="h-5 w-5" aria-hidden /></span>
                <div className="min-w-0">
                  <p className="break-words font-semibold">{h.roleTitle}</p>
                  <p className="break-words text-sm text-muted-foreground">{dept?.name ?? "—"}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {L.start}: <DateText iso={h.since} />
                    {h.expectedEndDate && <> · {L.expectedEnd}: <DateText iso={h.expectedEndDate} /></>}
                  </p>
                </div>
              </div>
              <Button asChild className="tap mt-3 h-auto w-full whitespace-normal sm:w-auto">
                <Link to={scope("/department") as "/department"} search={{ d: h.departmentId } as never}>
                  <span className="min-w-0 break-words">{L.openDepartment}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              </Button>
            </li>
          );
        })}
        {teaching.map((row) => (
          <li key={row.id} data-testid="teaching-responsibility" className="min-w-0 rounded-2xl border bg-background p-4">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-deep"><Briefcase className="h-5 w-5" aria-hidden /></span>
              <div className="min-w-0">
                <p className="break-words font-semibold">{L.teachingRole}</p>
                <p className="break-words text-sm text-muted-foreground">{L.teachingDept}</p>
                <p className="mt-1 text-xs text-muted-foreground">{L.start}: <DateText iso={row.joinDate} /></p>
              </div>
            </div>
            <Button asChild className="tap mt-3 h-auto w-full whitespace-normal sm:w-auto">
              <Link to={scope("/education") as "/education"} search={{ mode: "teacher" } as never} data-testid="open-teacher-workspace">
                <span className="min-w-0 break-words">{L.openTeaching}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
