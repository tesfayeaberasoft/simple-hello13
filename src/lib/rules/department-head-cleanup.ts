import type { Announcement, AuditLog, Department, DepartmentMember, RoleHolder, Student, Task, User } from "@/types/models";

/** Legacy sample department-head accounts that were never linked to a registered student. */
export const ORPHAN_HEAD_USER_IDS = ["u-dev", "u-mezmur"] as const;

export interface HeadCleanupData {
  users?: User[];
  students?: Student[];
  tasks?: Task[];
  announcements?: Announcement[];
  auditLogs?: AuditLog[];
  departments?: Department[];
  departmentMembers?: DepartmentMember[];
  roleHolders?: RoleHolder[];
}

/**
 * Removes the unlinked sample heads, hands their tasks and announcements to the school's chairperson
 * (active manager), drops their activity entries and clears plain-text heads/members that are not
 * registered students. Idempotent; never touches scores, finance, assets or teachers.
 */
export function cleanOrphanDepartmentHeads<T extends HeadCleanupData>(data: T, tenantId: string): T {
  const users = data.users ?? [];
  const orphans = users.filter(u => (ORPHAN_HEAD_USER_IDS as readonly string[]).includes(u.id) && u.role !== "student" && !u.studentId);
  const orphanIds = new Set(orphans.map(u => u.id));
  const orphanNames = new Set(orphans.map(u => u.fullName));
  const students = (data.students ?? []).filter(s => !s.tenantId || s.tenantId === tenantId);
  const studentNames = new Set(students.map(s => s.fullName.trim()));
  const chair = users.find(u => u.role === "manager" && u.active && !orphanIds.has(u.id) && (!u.tenantId || u.tenantId === tenantId));
  if (orphanIds.size) data.users = users.filter(u => !orphanIds.has(u.id));
  if (chair && data.tasks) data.tasks = data.tasks.map(task => task.assigneeUserId && orphanIds.has(task.assigneeUserId) ? { ...task, assigneeUserId: chair.id, assigneeName: chair.fullName } : task);
  if (chair && data.announcements) data.announcements = data.announcements.map(a => orphanIds.has(a.authorId) ? { ...a, authorId: chair.id, authorName: chair.fullName } : a);
  if (data.auditLogs) data.auditLogs = data.auditLogs.filter(log => !orphanIds.has(log.userId));
  const linkedHead = (d: Department) => !!d.headUserId && !orphanIds.has(d.headUserId) && (data.users ?? []).some(u => u.id === d.headUserId);
  if (data.departments) data.departments = data.departments.map(d => {
    if (linkedHead(d)) return d;
    if (!d.headUserId && (!d.leaderName || studentNames.has(d.leaderName.trim()))) return d;
    const { headUserId: _drop, ...rest } = d;
    return { ...rest, leaderName: studentNames.has(d.leaderName.trim()) && !orphanNames.has(d.leaderName) ? d.leaderName : "" };
  });
  if (data.departmentMembers) data.departmentMembers = data.departmentMembers.filter(m => studentNames.has(m.name.trim()));
  return data;
}
