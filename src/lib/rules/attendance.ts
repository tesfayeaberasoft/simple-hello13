import { studentInYear } from './year-roster';
import { inTenant, type LoginTenant } from './login';
import type { AttendanceSession, AttendanceSource, AttendanceStatus, LessonSchedule, Role, SchoolClass, Student, Weekday } from "@/types/models";

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** Monday-first order shown in the attendance session picker. */
export const SESSION_DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function weekdayOfDate(date: string): Weekday | undefined {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : WEEKDAYS[parsed.getUTCDay()];
}

export function validSessionTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

/** Stored name for a manually chosen day + time session, e.g. "ሰኞ · 09:00". */
export function manualSessionName(day: Weekday, time: string, dayLabels: Record<Weekday, string>): string {
  return `${dayLabels[day]} · ${time}`;
}

/** Dynamic attendance choices come only from this school's configured lessons on the selected date. */
export function attendanceScheduleOptions(
  lessons: readonly LessonSchedule[],
  classId: string,
  academicYearId: string,
  date: string,
  source: AttendanceSource,
): LessonSchedule[] {
  const parsed = new Date(`${date}T12:00:00Z`);
  const day = Number.isNaN(parsed.getTime()) ? undefined : WEEKDAYS[parsed.getUTCDay()];
  if (!day || !academicYearId) return [];
  return lessons
    .filter((lesson) => lesson.academicYearId === academicYearId && lesson.day === day && (source === "membership" || lesson.classId === classId))
    .sort((a, b) => a.start.localeCompare(b.start) || a.classId.localeCompare(b.classId));
}

/** Stored display name; scheduleId remains the stable identity for validation and idempotent replay. */
export function attendanceSessionName(lesson: LessonSchedule, classes: readonly SchoolClass[], includeClass: boolean): string {
  const time = `${lesson.start}–${lesson.end}`;
  if (!includeClass) return `${lesson.subject} · ${time}`;
  const className = classes.find((c) => c.id === lesson.classId)?.name ?? lesson.classId;
  return `${className} · ${lesson.subject} · ${time}`;
}

/** Unstamped legacy class sessions belong to teachers, never general membership history. */
export function attendanceSource(session: Pick<AttendanceSession, "source" | "recordedByRole">): AttendanceSource {
  return session.source ?? (session.recordedByRole === "membership_head" ? "membership" : "teacher");
}

export function attendanceForRole(sessions: AttendanceSession[], role: Role | undefined, stream?: AttendanceSource): AttendanceSession[] {
  const source = role === "membership_head" ? "membership" : role === "teacher" ? "teacher" : stream;
  return source ? sessions.filter(s => attendanceSource(s) === source) : sessions;
}

export function attendanceRoster(students: Student[], classes: SchoolClass[], group: string, yearId: string, source: AttendanceSource, tenant?: LoginTenant): Student[] {
  if (!yearId) return [];
  return students.flatMap(st => {
    if (tenant && !inTenant(st, tenant)) return [];
    const row = studentInYear(st, yearId);
    if (!row || row.status !== 'active') return [];
    const cls = classes.find(c => c.id === row.classId && c.academicYearId === yearId);
    if (!cls) return [];
    const matches = source === 'membership' && group === 'membership:all'
      || source === 'membership' && group.startsWith('division:') && (row.division_id ?? cls.division_id) === group.slice(9)
      || row.classId === group;
    return matches ? [row] : [];
  });
}

/** Only one session per class + academic year + date + session name. */
export function findSessionConflict(
  sessions: AttendanceSession[],
  key: Pick<AttendanceSession, "classId" | "academicYearId" | "date" | "sessionName" | "source">,
  ignoreId?: string,
): AttendanceSession | undefined {
  return sessions.find(
    (s) =>
      s.id !== ignoreId &&
      attendanceSource(s) === attendanceSource(key) &&
      s.classId === key.classId &&
      s.academicYearId === key.academicYearId &&
      s.date === key.date &&
      s.sessionName === key.sessionName,
  );
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  total: number;
  /** Late counts as attended. */
  percent: number;
}

export function summarize(statuses: AttendanceStatus[]): AttendanceSummary {
  const present = statuses.filter((s) => s === "present").length;
  const late = statuses.filter((s) => s === "late").length;
  const absent = statuses.filter((s) => s === "absent").length;
  const total = statuses.length;
  return { present, late, absent, total, percent: total ? ((present + late) / total) * 100 : 0 };
}

export function studentSummary(sessions: AttendanceSession[], studentId: string): AttendanceSummary {
  const statuses: AttendanceStatus[] = [];
  for (const s of sessions) {
    const r = s.records.find((x) => x.studentId === studentId);
    if (r) statuses.push(r.status);
  }
  return summarize(statuses);
}
