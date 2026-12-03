/** Tenant credential check (FR-101). Pure so the PHP backend can mirror it. */
import { isSchoolManager } from "./roles";
import type { Student, User } from "@/types/models";

export interface LoginTenant {
  id: string;
  slug: string;
}

export type LoginCheck =
  | { ok: true; user: User; createdFromStudent: boolean }
  | { ok: false; reason: "invalid" | "inactive" | "locked" };

export const normalizeLoginName = (v: string) => v.trim().toLowerCase();
export const normalizeSlug = (v: string) => v.trim().toLowerCase();

/** Resolves a school by slug or id (trimmed, case-insensitive). */
export function resolveSchool<S extends { id: string; slug: string }>(schools: S[], key: string): S | undefined {
  const k = normalizeSlug(key);
  if (!k) return undefined;
  return schools.find((s) => normalizeSlug(s.slug) === k) ?? schools.find((s) => s.id.toLowerCase() === k);
}

/** Finds the School Manager assigned to this school whose username matches (trimmed, case-insensitive). */
export function findAssignedManager<M extends { id: string; schoolId: string; username: string }>(
  managers: M[],
  school: { id: string; managerUserId?: string | undefined },
  username: string,
): M | undefined {
  const key = normalizeLoginName(username);
  if (!key) return undefined;
  return managers.find(
    (m) => (m.schoolId === school.id || (!!school.managerUserId && m.id === school.managerUserId)) && normalizeLoginName(m.username) === key,
  );
}

/** Every provided tenant identifier must match; legacy unscoped rows remain in their own dataset. */
export function inTenant(rec: { tenantId?: string | undefined; schoolSlug?: string | undefined }, tenant: LoginTenant | null): boolean {
  if (!tenant) return true;
  if (!rec.tenantId && !rec.schoolSlug) return true;
  return (!rec.tenantId || rec.tenantId === tenant.id) && (!rec.schoolSlug || rec.schoolSlug === tenant.slug);
}

/**
 * Looks up staff/manager users first, then registered students (by their login username).
 * Stored passwords compare exactly; seeded accounts without one accept `fallbackPassword`.
 */
export function checkTenantLogin(args: {
  users: User[];
  students: Student[];
  username: string;
  password: string;
  tenant: LoginTenant | null;
  fallbackPassword: string;
  maxFailed: number;
  newId: () => string;
  today: string;
}): LoginCheck {
  const key = normalizeLoginName(args.username);
  if (!key) return { ok: false, reason: "invalid" };
  const user = args.users.find(
    (u) => inTenant(u, args.tenant) && (normalizeLoginName(u.username) === key || (!!u.email && normalizeLoginName(u.email) === key)),
  );
  const student = args.students.find(
    (st) => inTenant(st, args.tenant) && (!!st.username && normalizeLoginName(st.username) === key || (user?.studentId === st.id)),
  );
  if (user) {
    if (user.credentialsPending) return { ok: false, reason: "inactive" };
    const expected = user.password ?? student?.password ?? args.fallbackPassword;
    if (user.failedLogins >= args.maxFailed) return { ok: false, reason: "locked" };
    if (args.password.trim() !== expected.trim()) return { ok: false, reason: "invalid" };
    const linked = user.studentId ? args.students.find((st) => st.id === user.studentId) : undefined;
    if (!user.active || (linked && linked.status !== "active")) return { ok: false, reason: "inactive" };
    return { ok: true, user, createdFromStudent: false };
  }
  if (!student) return { ok: false, reason: "invalid" };
  if (args.password.trim() !== (student.password ?? args.fallbackPassword).trim()) return { ok: false, reason: "invalid" };
  if (student.status !== "active") return { ok: false, reason: "inactive" };
  const created: User = {
    id: args.newId(),
    username: normalizeLoginName(student.username ?? key),
    fullName: student.fullName,
    email: "",
    phone: student.phone,
    role: "student",
    studentId: student.id,
    active: true,
    failedLogins: 0,
    ...(student.password ? { password: student.password } : {}),
    ...(args.tenant ? { tenantId: args.tenant.id, schoolSlug: args.tenant.slug } : {}),
    createdAt: args.today,
  };
  return { ok: true, user: created, createdFromStudent: true };
}

/**
 * Mirrors a school user's edited credential onto the matching School Manager account
 * (same id, or same school + username) so `/:schoolSlug/login` verifies one canonical password.
 * Keeps the manager's id, school, and role untouched; trims username/password.
 */
export function syncManagerCredential<M extends { id: string; schoolId: string; username: string; password?: string; mustChangePassword: boolean }>(
  managers: M[],
  user: { id: string; username: string; role: string; password?: string | undefined; mustChangePassword?: boolean | undefined; tenantId?: string | undefined },
): M[] {
  if (!isSchoolManager(user.role) || user.password === undefined) return managers;
  const name = normalizeLoginName(user.username);
  const password = user.password.trim();
  return managers.map((m) =>
    m.id === user.id || (!!user.tenantId && m.schoolId === user.tenantId && normalizeLoginName(m.username) === name)
      ? { ...m, username: name || m.username, password, mustChangePassword: !!user.mustChangePassword }
      : m,
  );
}
