import type { Department, RoleHolder, User } from '@/types/models';
import { assignmentFor, departmentKey, type DepartmentKey } from './leadership-assignments';
import { inTenant } from './login';
import type { LeadershipAssignment, LeadershipPolicy, LeadershipPosition } from '@/features/leadership/types/leadership.types';
import { activeAssignments } from './leadership-assignments';

/** Canonical lifecycle history supersedes legacy responsibility rows for the same student. */
export function workspaceAssignments(
  assignments: readonly LeadershipAssignment[], positions: readonly LeadershipPosition[], legacy: readonly RoleHolder[],
): RoleHolder[] {
  const canonicalStudents = new Set(assignments.map(a => `${a.tenant_id}:${a.studentId}`));
  return [
    ...legacy.filter(h => !canonicalStudents.has(`${h.tenant_id}:${h.studentId}`)),
    ...assignments.map(a => ({
      id: a.id, tenant_id: a.tenant_id, studentId: a.studentId, departmentId: a.departmentId,
      roleTitle: positions.find(p => p.id === a.positionId && p.tenant_id === a.tenant_id)?.name ?? '',
      since: a.startDate, status: a.status, meetingsHeld: 0, meetingsAttended: 0,
      ...(a.expectedEndDate ? { expectedEndDate: a.expectedEndDate } : {}),
      ...(a.endDate ? { endDate: a.endDate } : {}),
    })),
  ];
}

export function permittedWorkspaceAssignments(
  holders: readonly RoleHolder[], studentId: string | undefined, tenantId: string, today: string,
  policies: readonly LeadershipPolicy[],
): RoleHolder[] {
  const policy = policies.find(p => p.tenant_id === tenantId && p.isActive);
  const rows = activeAssignments(holders, studentId, tenantId, today, { allowMultiple: policy?.allowMultipleAssignments ?? true });
  return policy ? rows.slice(0, policy.maxActiveAssignments) : rows;
}

export const DEPARTMENT_ROLES: Record<DepartmentKey, User['role']> = {
  membership: 'membership_head', education: 'education_head', finance: 'finance_head',
  assets: 'asset_head', development: 'development_head', mezmur: 'mezmur_head',
  arts: 'arts_head', communication: 'communication_head', secretary: 'secretary',
};

/** An ephemeral operational actor, never a change to the student's saved account. */
export function departmentWorkspaceActor(
  user: User | undefined, holders: readonly RoleHolder[], departments: readonly Department[],
  tenant: { id: string; slug: string }, today: string, departmentId: string,
  policies: readonly LeadershipPolicy[] = [],
): User | undefined {
  if (!user || !user.active || user.role !== 'student' || !inTenant(user, tenant)) return undefined;
  const allowed = permittedWorkspaceAssignments(holders, user.studentId, tenant.id, today, policies);
  const assignment = assignmentFor(allowed, user.studentId, tenant.id, today, departmentId);
  const dept = departments.find(d => d.id === departmentId && d.tenant_id === tenant.id && d.active !== false);
  const key = departmentKey(dept);
  if (!assignment || !key) return undefined;
  return { ...user, role: DEPARTMENT_ROLES[key], departmentId };
}
/** Departments and head roles a student currently represents through active assignments. */
export interface LeadershipScope { departmentIds: string[]; roles: User['role'][] }
export const EMPTY_LEADERSHIP_SCOPE: LeadershipScope = { departmentIds: [], roles: [] };

export function leadershipScopeFor(
  user: User | undefined, holders: readonly RoleHolder[], departments: readonly Department[],
  tenantId: string, today: string, policies: readonly LeadershipPolicy[] = [],
): LeadershipScope {
  if (!user?.studentId || user.role !== 'student' || (user.tenantId && user.tenantId !== tenantId)) return EMPTY_LEADERSHIP_SCOPE;
  const scope: LeadershipScope = { departmentIds: [], roles: [] };
  for (const h of permittedWorkspaceAssignments(holders, user.studentId, tenantId, today, policies)) {
    const dept = departments.find(d => d.id === h.departmentId && d.tenant_id === tenantId && d.active !== false);
    const key = departmentKey(dept);
    if (!dept || !key) continue;
    scope.departmentIds.push(dept.id);
    scope.roles.push(DEPARTMENT_ROLES[key]);
  }
  return scope;
}
