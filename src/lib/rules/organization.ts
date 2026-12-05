import { t } from "@/i18n";
import type { DbData } from "@/stores/db";
import type { Department, EducationalDivision, EducationalLevel, OrganizationChange, SchoolClass, Student, User } from "@/types/models";

/** Department heads must be active student accounts linked to an active registered student of the same school. */
export function eligibleDepartmentHeads(users: User[], students: Student[], tenantId: string): User[] {
  return users.filter(u => u.active && u.role === "student" && (!u.tenantId || u.tenantId === tenantId) && students.some(s => s.id === u.studentId && s.status === "active" && (!s.tenantId || s.tenantId === tenantId)));
}

export function defaultOrganization(tenant_id: string) {
  const departments: Department[] = t.organization.standardDepartments.map(d => ({ id: `org-${d.key}`, standardKey: d.key, tenant_id, name: d.name, description: "", leaderName: "", color: "brand", icon: d.icon, active: true }));
  const divisions: EducationalDivision[] = t.organization.defaultDivisions.map((name, order) => ({ id: `division-${order}`, tenant_id, name, order, active: true, archived: false }));
  const levels: EducationalLevel[] = divisions.flatMap(d => t.organization.levelLetters.map((letter, order) => ({ id: `${d.id}-level-${order}`, tenant_id, division_id: d.id, name: `${d.name} ${letter}`, order, active: true, archived: false })));
  return { departments, divisions, levels };
}

/** v5 is additive: keep IDs, custom names, credentials, history, money and stock. */
export function upgradeOrganization(data: Partial<DbData>, tenant_id: string): void {
  const defaults = defaultOrganization(tenant_id);
  const legacy: Record<string, string> = { "d-edu": "education", "d-mezmur": "mezmur", "d-dev": "development", "d-pr": "communication" };
  const legacyNames: Record<string, string[]> = { education: ["ትምህርትና ሥልጠና ክፍል"], mezmur: ["የመዝሙር እና ኪነ ጥበብ ክፍል"], communication: ["ሕዝብ ግንኙነትና ሚዲያ ክፍል"] };
  data.departments = (data.departments ?? []).map(d => {
    const standardKey = d.standardKey ?? legacy[d.id] ?? defaults.departments.find(x => x.name === d.name)?.standardKey;
    const standard = defaults.departments.find(x => x.standardKey === standardKey);
    return { ...d, tenant_id, active: d.active ?? true, ...(standardKey ? { standardKey } : {}), ...(standard && legacyNames[standardKey ?? ""]?.includes(d.name) ? { name: standard.name } : {}) };
  });
  for (const d of defaults.departments) if (!data.departments.some(x => x.standardKey === d.standardKey)) data.departments.push(d);
  // The seed drama coordinator belongs to Arts; custom members keep their original links.
  data.departmentMembers = data.departmentMembers?.map(m => m.id === "dm-6" && m.departmentId === "d-mezmur" && m.roleTitle === "የድራማ አስተባባሪ" ? { ...m, departmentId: data.departments?.find(d => d.standardKey === "arts")?.id ?? m.departmentId } : m) ?? [];
  data.divisions ??= defaults.divisions;
  data.levels ??= defaults.levels;
  data.classes = data.classes?.map(c => {
    if (c.division_id) return c;
    const index = t.domain.classes.findIndex(d => d.level === c.level);
    let division = data.divisions?.find(d => d.id === `division-${index}`);
    if (!division) {
      division = { id: `legacy-division-${c.id}`, tenant_id, name: c.name, order: data.divisions?.length ?? 0, active: true, archived: false };
      data.divisions?.push(division);
    }
    let level = data.levels?.find(l => l.division_id === division?.id);
    if (!level) { level = { ...division, id: `legacy-level-${c.id}`, division_id: division.id, name: c.level || c.name, order: 0 }; data.levels?.push(level); }
    return { ...c, division_id: division.id, level_id: level.id };
  }) ?? [];
  data.students = data.students?.map(st => ({ ...st, ...classOrganization(data.classes?.find(c => c.id === st.classId)), enrollments: st.enrollments?.map(e => ({ ...e, ...classOrganization(data.classes?.find(c => c.id === e.classId)) })) ?? [] })) ?? [];
}

export function classOrganization(c: SchoolClass | undefined): { division_id?: string; level_id?: string } {
  return c?.division_id ? { division_id: c.division_id, ...(c.level_id ? { level_id: c.level_id } : {}) } : {};
}
export function selectableLevel(divisions: EducationalDivision[], levels: EducationalLevel[], divisionId: string, levelId: string, tenantId: string): boolean {
  return divisions.some(d => d.id === divisionId && d.tenant_id === tenantId && d.active && !d.archived)
    && (!levelId || levels.some(l => l.id === levelId && l.division_id === divisionId && l.tenant_id === tenantId && l.active && !l.archived));
}

export function organizationError(data: Pick<DbData, "departments" | "divisions" | "levels" | "users"> & Partial<Pick<DbData, "students">>, change: OrganizationChange, tenantId: string): string | null {
  const r = change.record;
  if (r.tenant_id !== tenantId || !r.name.trim()) return t.organization.invalidLink;
  const list = change.entity === "department" ? data.departments : change.entity === "division" ? data.divisions : data.levels;
  if (list.some(x => x.id !== r.id && x.name.trim() === r.name.trim() && (change.entity !== "level" || ("division_id" in x && x.division_id === change.record.division_id)))) return t.organization.duplicate;
  if (change.entity === "department") {
    const head = change.record.headUserId;
    if (head && !eligibleDepartmentHeads(data.users, data.students ?? [], tenantId).some(u => u.id === head)) return t.organization.invalidLink;
  } else {
    if (!Number.isInteger(change.record.order) || change.record.order < 0) return t.validation.invalid;
    if (change.entity === "level") {
      const parent = data.divisions.find(d => d.id === change.record.division_id && d.tenant_id === tenantId);
      if (!parent) return t.organization.invalidLink;
      const old = data.levels.find(l => l.id === change.record.id);
      if ((!old || old.archived && !change.record.archived || !old.active && change.record.active) && (!parent.active || parent.archived)) return t.organization.invalidLink;
      if (old && old.division_id !== change.record.division_id) return t.organization.invalidLink;
    }
  }
  return null;
}
export function ordered<T extends { order: number }>(records: T[]): T[] { return [...records].sort((a, b) => a.order - b.order); }
