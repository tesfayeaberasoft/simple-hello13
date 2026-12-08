import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, Building2, ShieldOff } from "lucide-react";
import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { useCurrentUser } from "@/hooks/use-session";
import { PageHeader } from "@/components/common/PageHeader";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { Button } from "@/components/ui/button";
import { useScopedPath } from "@/hooks/use-scoped-path";
import { todayIso } from "@/lib/ethiopian-calendar";
import { departmentWorkspaceActor, workspaceAssignments } from "@/lib/rules/department-workspace";
import { departmentKey } from "@/lib/rules/leadership-assignments";
import { DepartmentWorkspaceContext } from "@/context/department-workspace";
import { DepartmentPage } from "@/components/phase3/DepartmentPage";
import { MembershipPage } from "@/components/membership/MembershipPage";
import { EducationPage } from "@/components/education/EducationPage";
import { FinancePage } from "@/components/finance/FinancePage";
import { AssetsPage } from "@/components/assets/AssetsPage";
import { DevelopmentPage } from "@/components/development/DevelopmentPage";
import { DashboardPage } from '@/routes/_authenticated/dashboard';
import { assetDepartmentView, developmentView, financeDepartmentView } from '@/lib/rules/department-navigation';
import { TasksPage } from '@/components/tasks/TasksPage';
import { AttendancePage } from "@/components/attendance/AttendancePage";
import { useMyLeadership } from "./use-my-leadership";

const L = t.studentLeadership;

/** One student identity, a separately validated operational workspace for each active appointment. */
export function DepartmentDashboardPage() {
  const { active } = useMyLeadership();
  const user = useCurrentUser();
  const db = useDb();
  const scope = useScopedPath();
  const search: Record<string, unknown> = useRouterState({ select: s => s.location.search });
  const wanted = typeof search["d"] === "string" ? search["d"] : undefined;
  const assignment = wanted ? active.find(h => h.departmentId === wanted) : active[0];
  const dept = db.departments.find(d => d.id === assignment?.departmentId && d.tenant_id === db.tenantId);
  const key = departmentKey(dept);
  const actor = dept && db.tenantId && db.tenantSlug ? departmentWorkspaceActor(
    user, workspaceAssignments(db.leadershipAssignments, db.leadershipPositions, db.roleHolders), db.departments,
    { id: db.tenantId, slug: db.tenantSlug }, todayIso(), dept.id, db.leadershipPolicies,
  ) : undefined;
  const back = <Button asChild variant="outline" className="tap h-auto whitespace-normal"><Link to={scope("/dashboard") as "/dashboard"}><ArrowLeft className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{L.backToStudent}</span></Link></Button>;
  if (!assignment || !dept || !key || !actor) return <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 text-center"><ShieldOff className="h-8 w-8 text-destructive" /><h1 className="text-lg font-semibold">{L.noAccessTitle}</h1><p className="text-sm text-muted-foreground">{L.noAccessBody}</p>{back}</div>;

  const content = search["tab"] === "department-report" ? <ReportsPage department={key} />
    : key === "membership" ? (search["tab"] === "membership-attendance" ? <AttendancePage /> : <MembershipPage />)
    : key === "education" ? (search['tab'] === 'department-tasks' ? <TasksPage /> : <EducationPage />)
    : key === "finance" ? (financeDepartmentView(search['tab']) === 'tasks' ? <TasksPage /> : financeDepartmentView(search['tab']) === 'finance' ? <FinancePage /> : <DashboardPage />)
    : key === "assets" ? (assetDepartmentView(search['tab']) === 'tasks' ? <TasksPage /> : assetDepartmentView(search['tab']) === 'assets' ? <AssetsPage /> : <DashboardPage />)
    : key === "development" ? (developmentView(search['tab']) === 'projects' ? <DevelopmentPage /> : <DashboardPage />)
    : <DepartmentPage module={key} />;

  return <div className="min-w-0 space-y-5">
    <PageHeader title={dept.name} description={`${L.departmentDashboard} · ${assignment.roleTitle}`} icon={Building2} actions={back} />
    {active.length > 1 && <nav aria-label={L.selectDepartment} className="flex min-w-0 flex-wrap gap-2">{active.map(h => <Button asChild key={h.id} variant={h.id === assignment.id ? "default" : "outline"} className="tap h-auto max-w-full whitespace-normal"><Link to={scope("/department") as "/department"} search={{ d: h.departmentId } as never}><span className="min-w-0 break-words">{db.departments.find(d => d.id === h.departmentId)?.name} · {h.roleTitle}</span></Link></Button>)}</nav>}
    <DepartmentWorkspaceContext.Provider value={{ actor, departmentId: dept.id, departmentKey: key }}>
      <div key={`${dept.id}:${search['tab'] ?? ''}`} className="min-w-0">{content}</div>
    </DepartmentWorkspaceContext.Provider>
  </div>;
}
