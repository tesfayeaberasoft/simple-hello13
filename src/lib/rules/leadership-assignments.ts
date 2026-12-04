import type { Announcement, Department, DepartmentMember, RoleHolder, Task } from "@/types/models";

/**
 * Leadership is an extra responsibility held by an existing student: one account,
 * many dated assignments. Frontend checks are UX only; the backend must re-validate.
 */
export type DepartmentKey =
  | "membership" | "education" | "communication" | "secretary" | "finance"
  | "assets" | "mezmur" | "arts" | "development";

/** Permission strings each department's assignment grants (mirrors the future API scopes). */
export const DEPARTMENT_PERMISSIONS: Record<DepartmentKey, string[]> = {
  membership: ["membership.view", "membership.create", "membership.update", "membership.attendance.manage", "department.reports.view"],
  education: ["education.view", "education.teachers.manage", "education.classes.manage", "department.reports.view"],
  communication: ["communication.announcements.manage", "department.reports.view"],
  secretary: ["secretary.documents.manage", "department.reports.view"],
  finance: ["finance.view", "finance.transactions.manage", "department.reports.view"],
  assets: ["assets.manage", "department.reports.view"],
  mezmur: ["mezmur.manage", "communication.announcements.manage", "department.reports.view"],
  arts: ["arts.manage", "communication.announcements.manage", "department.reports.view"],
  development: ["development.manage", "communication.announcements.manage", "department.reports.view"],
};

export interface LeadershipPolicy { allowMultiple: boolean }
export const DEFAULT_LEADERSHIP_POLICY: LeadershipPolicy = { allowMultiple: true };

export function departmentKey(dept: Pick<Department, "standardKey"> | undefined): DepartmentKey | undefined {
  const k = dept?.standardKey;
  return k && k in DEPARTMENT_PERMISSIONS ? (k as DepartmentKey) : undefined;
}

/** Active = not ended/transferred/removed, started on or before today and not past its end date. */
export function isAssignmentActive(h: RoleHolder, today: string): boolean {
  if ((h.status ?? "active") !== "active") return false;
  if (h.since && h.since > today) return false;
  if (h.endDate && h.endDate < today) return false;
  return true;
}

/** Active assignments of one student in one school, newest first; policy may limit to one. */
export function activeAssignments(
  holders: readonly RoleHolder[], studentId: string | undefined, tenantId: string, today: string,
  policy: LeadershipPolicy = DEFAULT_LEADERSHIP_POLICY,
): RoleHolder[] {
  if (!studentId) return [];
  const list = holders
    .filter((h) => h.studentId === studentId && h.tenant_id === tenantId && !!h.departmentId && isAssignmentActive(h, today))
    .sort((a, b) => b.since.localeCompare(a.since));
  return policy.allowMultiple ? list : list.slice(0, 1);
}

/** All assignments (history included) of a student, newest first. */
export function assignmentHistory(holders: readonly RoleHolder[], studentId: string | undefined, tenantId: string): RoleHolder[] {
  if (!studentId) return [];
  return holders.filter((h) => h.studentId === studentId && h.tenant_id === tenantId).sort((a, b) => b.since.localeCompare(a.since));
}

/** The assignment that opens a given department dashboard, or undefined when access is denied. */
export function assignmentFor(
  holders: readonly RoleHolder[], studentId: string | undefined, tenantId: string, today: string, departmentId?: string,
  policy: LeadershipPolicy = DEFAULT_LEADERSHIP_POLICY,
): RoleHolder | undefined {
  const list = activeAssignments(holders, studentId, tenantId, today, policy);
  return departmentId ? list.find((h) => h.departmentId === departmentId) : list[0];
}

export function assignmentPermissions(h: RoleHolder | undefined, departments: readonly Department[]): string[] {
  if (!h) return [];
  const key = departmentKey(departments.find((d) => d.id === h.departmentId));
  return key ? DEPARTMENT_PERMISSIONS[key] : ["department.reports.view"];
}

/** Ends an assignment without deleting it, so the leadership history stays intact. */
export function endAssignment(h: RoleHolder, status: Exclude<RoleHolder["status"], "active" | undefined>, endDate: string): RoleHolder {
  return { ...h, status, endDate };
}

export type DepartmentSection = "overview" | "members" | "tasks" | "schedule" | "reports" | "history";

/** Dashboard sections an assignment opens; no permissions means no department pages at all. */
export function departmentSections(permissions: readonly string[]): DepartmentSection[] {
  if (!permissions.length) return [];
  return ["overview", "members", "tasks", "schedule", ...(permissions.includes("department.reports.view") ? (["reports"] as const) : []), "history"];
}

export interface DepartmentRecords { members: DepartmentMember[]; leaders: RoleHolder[]; tasks: Task[]; updates: Announcement[] }

/** Only the selected department's records in the active school, so two assignments never mix data. */
export function departmentRecords(
  departmentId: string, tenantId: string, today: string,
  src: { members: readonly DepartmentMember[]; holders: readonly RoleHolder[]; tasks: readonly Task[]; announcements: readonly Announcement[] },
): DepartmentRecords {
  return {
    members: src.members.filter((m) => m.departmentId === departmentId),
    leaders: src.holders.filter((h) => h.tenant_id === tenantId && h.departmentId === departmentId && isAssignmentActive(h, today)),
    tasks: src.tasks.filter((x) => x.departmentId === departmentId),
    updates: src.announcements
      .filter((a) => (!a.tenant_id || a.tenant_id === tenantId) && (a.departmentId === departmentId || (a.targetType === "department" && a.targetIds.includes(departmentId))))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}
