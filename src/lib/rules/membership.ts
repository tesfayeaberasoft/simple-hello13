import type { AttendanceSession, RoleHolder, Student, User } from "@/types/models";

export interface StudentAttendance { studentId: string; sessions: number; present: number; absent: number; late: number; rate: number; trailingAbsences: number }

/** Per-student attendance from recorded class sessions (newest last for streaks). */
export function studentAttendance(sessions: readonly AttendanceSession[], studentId: string, from?: string): StudentAttendance {
  const mine = sessions
    .filter((s) => (!from || s.date >= from))
    .map((s) => ({ date: s.date, rec: s.records.find((r) => r.studentId === studentId) }))
    .filter((x): x is { date: string; rec: NonNullable<typeof x.rec> } => !!x.rec)
    .sort((a, b) => a.date.localeCompare(b.date));
  const present = mine.filter((x) => x.rec.status === "present").length;
  const late = mine.filter((x) => x.rec.status === "late").length;
  const absent = mine.filter((x) => x.rec.status === "absent").length;
  let trailing = 0;
  for (let i = mine.length - 1; i >= 0 && mine[i]?.rec.status === "absent"; i--) trailing++;
  return {
    studentId,
    sessions: mine.length,
    present,
    absent,
    late,
    rate: mine.length ? Math.round(((present + late) / mine.length) * 100) : 0,
    trailingAbsences: trailing,
  };
}

/** Needs follow-up: 3+ absences, 2+ absences in a row, or attendance under 60%. */
export function needsFollowUp(a: StudentAttendance): boolean {
  if (a.sessions === 0) return false;
  return a.absent >= 3 || a.trailingAbsences >= 2 || a.rate < 60;
}

/** Regular attender: at least 3 sessions recorded and 80%+ present or late. */
export function isRegular(a: StudentAttendance): boolean {
  return a.sessions >= 3 && a.rate >= 80;
}

export interface MembershipKpis { total: number; active: number; inactive: number; transferred: number; graduated: number; regular: number; followUp: number; roleHolders: number }

export type FollowUpReason = "many" | "streak" | "low";
/** Why a student needs follow-up, in the order the rule checks them. */
export function followUpReasons(a: StudentAttendance): FollowUpReason[] {
  if (a.sessions === 0) return [];
  const out: FollowUpReason[] = [];
  if (a.absent >= 3) out.push("many");
  if (a.trailingAbsences >= 2) out.push("streak");
  if (a.rate < 60) out.push("low");
  return out;
}

export function membershipKpis(students: readonly Student[], sessions: readonly AttendanceSession[], holders: readonly RoleHolder[]): MembershipKpis {
  const current = students.filter((s) => s.status === "active");
  const stats = current.map((s) => studentAttendance(sessions, s.id));
  return {
    total: students.length,
    active: current.length,
    inactive: students.filter((s) => s.status === "inactive").length,
    transferred: students.filter((s) => s.status === "transferred").length,
    graduated: students.filter((s) => s.status === "graduated").length,
    regular: stats.filter(isRegular).length,
    followUp: stats.filter(needsFollowUp).length,
    roleHolders: new Set(holders.map((h) => h.studentId)).size,
  };
}

/** Next unique student code for the school, never reusing an existing code. */
export function nextStudentCode(students: readonly Pick<Student, "code">[], prefix = "ቅሚ"): string {
  const taken = new Set(students.map((s) => s.code));
  let n = students.length + 1;
  let code = `${prefix}-${String(n).padStart(3, "0")}`;
  while (taken.has(code)) code = `${prefix}-${String(++n).padStart(3, "0")}`;
  return code;
}

/** Organizational registration and the online account are separate: a student may exist without a login. */
export function hasLoginAccount(studentId: string, users: readonly Pick<User, "studentId">[]): boolean {
  return users.some((u) => u.studentId === studentId);
}

export function participationRate(h: Pick<RoleHolder, "meetingsHeld" | "meetingsAttended">): number {
  return h.meetingsHeld > 0 ? Math.round((h.meetingsAttended / h.meetingsHeld) * 100) : 0;
}
