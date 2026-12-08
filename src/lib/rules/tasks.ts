import type { Student, Task, Teacher, User } from "@/types/models";
import { EMPTY_LEADERSHIP_SCOPE, type LeadershipScope } from "./department-workspace";
import { can } from '@/lib/permissions';
import { inTenant, type LoginTenant } from './login';

export type TaskInput = Omit<Task, 'id' | 'createdAt'> & { id?: string; clientUuid?: string };

export function taskRecipients(actor: User, users: readonly User[], teachers: readonly Teacher[], students: readonly Student[], tenant: LoginTenant): User[] {
  return users.filter(u => u.active && inTenant(u, tenant) && (actor.role !== 'education_head' || teachers.some(teacher =>
    teacher.tenant_id === tenant.id && teacher.userId === u.id && teacher.status === 'active' && (u.role === 'teacher' || u.role === 'student' && teacher.studentId === u.studentId && students.some(s => s.id === u.studentId && s.status === 'active' && inTenant(s, tenant))))));
}

export function taskManageAllowed(task: Task, actor: User, tenant: LoginTenant): boolean {
  return inTenant(actor, tenant) && (!task.tenant_id || task.tenant_id === tenant.id) && (!task.schoolSlug || task.schoolSlug === tenant.slug)
    && can(actor.role, 'tasks.manage') && (actor.role !== 'education_head' || !!actor.departmentId && task.departmentId === actor.departmentId);
}

/** Direct assignments plus department tasks represented by the user's current active leadership. */
export function taskVisibleToUser(
  task: Task,
  user: User,
  leadership: LeadershipScope = EMPTY_LEADERSHIP_SCOPE,
): boolean {
  if (task.tenant_id && user.tenantId && task.tenant_id !== user.tenantId || task.schoolSlug && user.schoolSlug && task.schoolSlug !== user.schoolSlug) return false;
  if (task.assigneeUserId) return task.assigneeUserId === user.id;
  if (!task.departmentId) return false;
  if (user.role !== "student" && user.departmentId === task.departmentId) return true;
  return leadership.departmentIds.includes(task.departmentId);
}
