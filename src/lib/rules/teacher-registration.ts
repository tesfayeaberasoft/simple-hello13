import type { Student, Teacher, User } from '@/types/models';
import { can, type Permission } from '@/lib/permissions';
import { inTenant, type LoginTenant } from './login';
import { isValidUsername, normalizeUsername, uniqueUsername } from './student-username';
import type { LeadershipAssignment, LeadershipPolicy, LeadershipPosition } from '@/features/leadership/types/leadership.types';
import type { Department, RoleHolder } from '@/types/models';
import { workspaceAssignments } from './department-workspace';
import { isAssignmentActive } from './leadership-assignments';

export type TeacherInput = Omit<Teacher, 'id' | 'tenant_id' | 'code'> & { id?: string };

/** New or restored teaching appointments obey the school's policy; ordinary active edits and ending remain available. */
export function studentTeachingAppointmentBlocked(studentId: string, input: Pick<Teacher, 'status'>, existing: Teacher | undefined, source: {
  leadershipAssignments: readonly LeadershipAssignment[]; leadershipPositions: readonly LeadershipPosition[];
  roleHolders: readonly RoleHolder[]; leadershipPolicies: readonly LeadershipPolicy[]; departments: readonly Department[];
}, tenantId: string, today: string): boolean {
  if (input.status !== 'active' || existing?.status === 'active') return false;
  const policy = source.leadershipPolicies.find(p => p.tenant_id === tenantId && p.isActive);
  if (policy?.allowMultipleAssignments) return false;
  return workspaceAssignments(source.leadershipAssignments, source.leadershipPositions, source.roleHolders).some(a =>
    a.tenant_id === tenantId && a.studentId === studentId && isAssignmentActive(a, today));
}

/** Safe, unique external-teacher login derived from the tenant-owned teacher code. */
export function externalTeacherUsername(code: string, users: readonly User[], tenantId: string): string {
  const digits = code.replace(/\D/g, '');
  const base = `teacher${digits || '1'}`.slice(0, 32);
  const taken = users.filter(user => !user.tenantId || user.tenantId === tenantId).map(user => user.username);
  return uniqueUsername(base, taken);
}

/** Explicit blank edits regenerate a login; omitted edits preserve existing credentials. */
export function resolveExternalTeacherUsername(value: string, code: string, users: readonly User[], tenant: LoginTenant, accountId?: string) {
  const scoped = users.filter(user => user.id !== accountId && inTenant(user, tenant));
  const username = normalizeUsername(value.replace(/\s+/g, '')) || externalTeacherUsername(code, scoped, tenant.id);
  if (!isValidUsername(username)) return { ok: false, error: 'usernameInvalid' } as const;
  if (scoped.some(user => normalizeUsername(user.username) === username)) return { ok: false, error: 'usernameTaken' } as const;
  return { ok: true, username } as const;
}

/** Student selection never provisions or changes an account. */
export function studentTeacherIdentity(studentId: string, students: readonly Student[], users: readonly User[], teachers: readonly Teacher[], tenant: LoginTenant, teacherId?: string) {
  const student = students.find(s => s.id === studentId && s.status === 'active' && inTenant(s, tenant));
  if (!student) return { ok: false, error: 'invalid' } as const;
  const user = users.find(u => u.studentId === student.id && u.role === 'student' && inTenant(u, tenant));
  if (!user) return { ok: false, error: 'missingAccount' } as const;
  if (teachers.some(row => row.id !== teacherId && row.tenant_id === tenant.id && (row.userId === user.id || row.studentId === student.id))) return { ok: false, error: 'duplicate' } as const;
  return { ok: true, student, user } as const;
}

/** Canonical active teaching responsibility, scoped to the current school and account. */
export function hasTeachingResponsibility(user: User | undefined, teachers: readonly Teacher[], tenantId: string | null | undefined, slug?: string | null): boolean {
  if (!user?.active || !tenantId || (user.tenantId && user.tenantId !== tenantId) || (slug && user.schoolSlug && user.schoolSlug !== slug)) return false;
  return teachers.some(row => row.userId === user.id && row.tenant_id === tenantId && row.status === 'active' && (user.role === 'teacher' || (user.role === 'student' && !!user.studentId && row.studentId === user.studentId)));
}

/** Active teaching rows a student-teacher sees as a leadership responsibility on the student dashboard. */
export function activeTeachingResponsibilities(user: User | undefined, teachers: readonly Teacher[], tenantId: string | null | undefined, slug?: string | null): Teacher[] {
  if (user?.role !== 'student' || !hasTeachingResponsibility(user, teachers, tenantId, slug)) return [];
  return teachers.filter(row => row.userId === user.id && row.tenant_id === tenantId && row.status === 'active' && row.studentId === user.studentId);
}

const EXTERNAL_TEACHER_DENIED_PERMISSIONS: readonly Permission[] = ['events.view', 'events.manage', 'mezmur.library', 'mezmur.view', 'mezmur.manage'];

/** External teachers use every ordinary teacher tool except events and Mezmur. */
export function teacherPermissionAllowed(user: Pick<User, 'role' | 'teacherOnly'> | undefined, permission: Permission): boolean {
  if (!user) return false;
  if (user.teacherOnly && (user.role !== 'teacher' || EXTERNAL_TEACHER_DENIED_PERMISSIONS.includes(permission))) return false;
  return can(user.role, permission);
}

export function teacherWorkspaceAllows(user: Pick<User, 'role' | 'teacherOnly'>, pathname: string): boolean {
  return !user.teacherOnly || (user.role === 'teacher' && teachingPageAllowed(pathname, true));
}

/** Presentation-only teacher actor: never persist it or use it to grant department management. */
export function studentTeachingActor(user: User | undefined, teachers: readonly Teacher[], tenantId: string | null, slug: string | null): User | undefined {
  if (user?.role !== 'student' || !hasTeachingResponsibility(user, teachers, tenantId, slug)) return undefined;
  const teaching = activeTeachingResponsibilities(user, teachers, tenantId, slug)[0];
  if (!teaching) return undefined;
  return { ...user, role: 'teacher', classIds: [...teaching.classIds], teacherOnly: false };
}

const TEACHING_PAGES = ['dashboard', 'education', 'classes', 'attendance', 'events', 'tasks', 'announcements', 'mezmur-library'] as const;
const EXTERNAL_DENIED_PAGES = new Set(['events', 'mezmur-library']);

export function teachingPageAllowed(pathname: string, external = false): boolean {
  const segment = pathname.split('/').filter(Boolean).at(-1) ?? '';
  if (external && EXTERNAL_DENIED_PAGES.has(segment)) return false;
  return (TEACHING_PAGES as readonly string[]).includes(segment);
}