import { useDb } from "@/stores/db";
import { useCurrentUser } from "@/hooks/use-session";
import { assignmentHistory } from "@/lib/rules/leadership-assignments";
import { workspaceAssignments, permittedWorkspaceAssignments } from '@/lib/rules/department-workspace';
import { DEFAULT_TENANT_ID } from "@/lib/rules/tenant-data";
import { todayIso } from "@/lib/ethiopian-calendar";

/** The signed-in student's active leadership assignments (empty for everyone else). */
export function useMyLeadership() {
  const user = useCurrentUser();
  const legacy = useDb((s) => s.roleHolders);
  const assignments = useDb((s) => s.leadershipAssignments);
  const positions = useDb((s) => s.leadershipPositions);
  const policies = useDb((s) => s.leadershipPolicies);
  const departments = useDb((s) => s.departments);
  const holders = workspaceAssignments(assignments, positions, legacy);
  const tenantId = useDb((s) => s.tenantId) ?? DEFAULT_TENANT_ID;
  const studentId = user?.role === "student" ? user.studentId : undefined;
  return {
    active: permittedWorkspaceAssignments(holders, studentId, tenantId, todayIso(), policies).filter(h => departments.some(d => d.id === h.departmentId && d.tenant_id === tenantId && d.active !== false)),
    history: assignmentHistory(holders, studentId, tenantId),
    studentId,
    tenantId,
  };
}
