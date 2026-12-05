import { inLevel, teacherCovers } from "@/lib/rules/classes";
import type { Assessment, LessonSchedule, SchoolClass, Student, Teacher, User } from "@/types/models";

/** "HH:MM" → minutes since midnight; NaN when malformed. */
export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return Number.NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return Number.NaN;
  return h * 60 + min;
}

/** Half-open overlap: 08:00–09:00 and 09:00–10:00 do not overlap. */
export function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export type ScheduleError = "time_invalid" | "teacher_conflict" | "room_conflict";
export type ScheduleDraft = Pick<LessonSchedule, "tenant_id" | "academicYearId" | "teacherId" | "day" | "start" | "end" | "room"> & { id?: string };

const sameRoom = (a: string, b: string) => a.trim().toLowerCase() !== "" && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Blocks a schedule whose teacher or classroom is already booked at an overlapping time (same school, year, day). */
export function findScheduleConflict(
  draft: ScheduleDraft,
  existing: readonly LessonSchedule[],
): { error: ScheduleError; with?: LessonSchedule } | null {
  const s = toMinutes(draft.start);
  const e = toMinutes(draft.end);
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return { error: "time_invalid" };
  for (const x of existing) {
    if (x.id === draft.id) continue;
    if (x.tenant_id !== draft.tenant_id || x.academicYearId !== draft.academicYearId || x.day !== draft.day) continue;
    if (!timesOverlap(draft.start, draft.end, x.start, x.end)) continue;
    if (x.teacherId === draft.teacherId) return { error: "teacher_conflict", with: x };
    if (sameRoom(x.room, draft.room)) return { error: "room_conflict", with: x };
  }
  return null;
}

export const COURSEWORK_MAX = 40;
export const EXAM_MAX = 60;

type ScoreInput = Pick<Assessment, "coursework" | "exam"> & { items?: Assessment["items"] | undefined };

export function validScore(a: ScoreInput): boolean {
  if (a.items?.length) return a.items.every((i) => !!i.label.trim() && Number.isFinite(i.score) && Number.isFinite(i.max) && i.max > 0 && i.score >= 0 && i.score <= i.max);
  return Number.isFinite(a.coursework) && Number.isFinite(a.exam) &&
    a.coursework >= 0 && a.coursework <= COURSEWORK_MAX && a.exam >= 0 && a.exam <= EXAM_MAX;
}

/** Normalize custom assessments to 100; retain legacy 40/60 scores unchanged. */
export function finalScore(a: ScoreInput): number {
  if (a.items?.length) {
    const max = a.items.reduce((x, i) => x + i.max, 0);
    return max > 0 ? Math.round((a.items.reduce((x, i) => x + i.score, 0) / max) * 1000) / 10 : 0;
  }
  return Math.round((a.coursework + a.exam) * 10) / 10;
}

export type PerformanceLevel = "excellent" | "very_good" | "good" | "pass" | "support";
export function performanceLevel(score: number): PerformanceLevel {
  if (score >= 90) return "excellent";
  if (score >= 80) return "very_good";
  if (score >= 70) return "good";
  if (score >= 50) return "pass";
  return "support";
}

export interface RankedStudent { studentId: string; average: number; subjects: number; rank: number; level: PerformanceLevel }

/** Average of each student's final scores in one class/year; equal averages share a rank (1, 1, 3). */
export function rankClass(assessments: readonly Assessment[], classId: string, academicYearId: string, levelId?: string): RankedStudent[] {
  const by = new Map<string, Map<string, number>>();
  for (const a of assessments) {
    if (a.classId !== classId || a.academicYearId !== academicYearId || !inLevel(a.level_id, levelId)) continue;
    const subjects = by.get(a.studentId) ?? new Map<string, number>();
    subjects.set(a.subject.trim(), finalScore(a));
    by.set(a.studentId, subjects);
  }
  const rows = [...by.entries()].map(([studentId, subjects]) => { const scores = [...subjects.values()]; return ({
    studentId,
    average: Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 10) / 10,
    subjects: scores.length,
  }); });
  rows.sort((a, b) => b.average - a.average);
  return rows.map((r, i) => {
    const firstEqual = rows.findIndex((x) => x.average === r.average);
    return { ...r, rank: (firstEqual === -1 ? i : firstEqual) + 1, level: performanceLevel(r.average) };
  });
}

export interface SubjectRank { studentId: string; score: number; rank: number; level: PerformanceLevel }

/** Ranks one subject only, by its score out of 100; equal scores share a rank (1, 1, 3). */
export function rankSubject(assessments: readonly Assessment[], classId: string, academicYearId: string, subject: string, levelId?: string): SubjectRank[] {
  const key = subject.trim();
  if (!key) return [];
  const by = new Map<string, number>();
  for (const a of assessments) {
    if (a.classId !== classId || a.academicYearId !== academicYearId || a.subject.trim() !== key || !inLevel(a.level_id, levelId)) continue;
    by.set(a.studentId, Math.min(100, Math.max(0, finalScore(a))));
  }
  const rows = [...by.entries()].map(([studentId, score]) => ({ studentId, score })).sort((a, b) => b.score - a.score);
  return rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.score === r.score) + 1, level: performanceLevel(r.score) }));
}

/** Subjects in a class/year (optionally one level) that have any recorded score. */
export function scoredSubjects(assessments: readonly Assessment[], classId: string, academicYearId: string, levelId?: string): string[] {
  return [...new Set(assessments.filter((a) => a.classId === classId && a.academicYearId === academicYearId && inLevel(a.level_id, levelId)).map((a) => a.subject.trim()).filter(Boolean))].sort();
}

/** Scheduled vs completed sessions per teacher; flags 2+ absences. */
export function teacherAttendanceSummary(
  records: readonly { teacherId: string; status: "completed" | "absent" | "late" }[],
  teacherId: string,
): { total: number; completed: number; absent: number; late: number; flagged: boolean } {
  const mine = records.filter((r) => r.teacherId === teacherId);
  const absent = mine.filter((r) => r.status === "absent").length;
  return {
    total: mine.length,
    completed: mine.filter((r) => r.status === "completed").length,
    absent,
    late: mine.filter((r) => r.status === "late").length,
    flagged: absent >= 2,
  };
}

export function teacherForUser(teachers: readonly Teacher[], user: Pick<User, "id">): Teacher | undefined {
  return teachers.find((teacher) => teacher.userId === user.id || teacher.id === `t-${user.id}`);
}

/** Class assignment accepts both the staff account link and the education department's teacher record. */
export function assignedClassesForTeacher(
  user: Pick<User, "id" | "classIds">,
  teachers: readonly Teacher[],
  classes: readonly SchoolClass[],
): SchoolClass[] {
  const teacher = teacherForUser(teachers, user);
  if (teacher) return classes.filter((schoolClass) => teacher.classIds.includes(schoolClass.id));
  return classes.filter((schoolClass) =>
    schoolClass.teacherIds.includes(user.id) ||
    !!user.classIds?.includes(schoolClass.id));
}

/** A teacher sees only lessons assigned to them; account-only legacy assignments fall back to their classes. */
export function assignedLessonsForTeacher(
  user: Pick<User, "id" | "classIds">,
  teachers: readonly Teacher[],
  classes: readonly SchoolClass[],
  lessons: readonly LessonSchedule[],
): LessonSchedule[] {
  const teacher = teacherForUser(teachers, user);
  const classIds = new Set(assignedClassesForTeacher(user, teachers, classes).map((schoolClass) => schoolClass.id));
  return lessons.filter((lesson) => teacher ? lesson.teacherId === teacher.id : classIds.has(lesson.classId));
}

/** Mirrors the backend rule: teachers can score only their own class/year/subject and enrolled students. */
export function teacherCanEnterScore(
  user: Pick<User, "id" | "role" | "classIds"> & Partial<Pick<User, "studentId" | "tenantId" | "schoolSlug" | "active">>,
  teachers: readonly Teacher[],
  classes: readonly SchoolClass[],
  students: readonly Student[],
  lessons: readonly LessonSchedule[],
  input: Pick<Assessment, "classId" | "studentId" | "academicYearId" | "subject" | "level_id">,
): boolean {
  const linked = teacherForUser(teachers, user);
  if ((user.role !== "teacher" && !(user.role === "student" && user.studentId && linked?.studentId === user.studentId && linked.userId === user.id)) || !input.subject.trim() || user.active === false) return false;
  if (linked && (linked.status !== 'active' || (user.tenantId && linked.tenant_id !== user.tenantId))) return false;
  if (!assignedClassesForTeacher(user, teachers, classes).some((schoolClass) => schoolClass.id === input.classId && schoolClass.academicYearId === input.academicYearId)) return false;
  const student = students.find((candidate) => candidate.id === input.studentId && candidate.status === "active");
  if (!student?.enrollments.some((enrollment) => enrollment.classId === input.classId && enrollment.academicYearId === input.academicYearId && enrollment.status === "enrolled")) return false;
  const teacher = teacherForUser(teachers, user);
  const level = student.level_id;
  if (input.level_id && input.level_id !== level) return false;
  if (teacher && !teacherCovers(teacher.classIds, teacher.levelKeys, input.classId, level)) return false;
  return assignedLessonsForTeacher(user, teachers, classes, lessons).some((lesson) =>
    lesson.classId === input.classId &&
    lesson.academicYearId === input.academicYearId &&
    lesson.subject.trim() === input.subject.trim() &&
    (!lesson.level_id || lesson.level_id === level));
}

/** Subjects the Education department assigned to this teacher for one class/year (and level). */
export function teacherSubjects(
  user: Pick<User, "id" | "classIds">,
  teachers: readonly Teacher[],
  classes: readonly SchoolClass[],
  lessons: readonly LessonSchedule[],
  classId: string,
  academicYearId: string,
  levelId?: string,
): string[] {
  return [...new Set(assignedLessonsForTeacher(user, teachers, classes, lessons)
    .filter((l) => l.classId === classId && l.academicYearId === academicYearId && (!levelId || !l.level_id || l.level_id === levelId))
    .map((l) => l.subject.trim()).filter(Boolean))];
}

/** Only the Education & Training Department assigns teachers to classes. */
export function canAssignTeachers(role: string | undefined): boolean {
  return role === "education_head";
}

/** One class's lessons, ordered by weekday then start time. */
export function classSchedule(lessons: readonly LessonSchedule[], classId: string, academicYearId?: string): LessonSchedule[] {
  const order = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  return lessons
    .filter((l) => l.classId === classId && (!academicYearId || l.academicYearId === academicYearId))
    .sort((a, b) => order.indexOf(a.day) - order.indexOf(b.day) || a.start.localeCompare(b.start));
}

/** Score-entry student search by name, code or id (case-insensitive). */
export function searchRoster<S extends Pick<Student, "id" | "fullName" | "code">>(students: readonly S[], query: string): S[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...students];
  return students.filter((s) => s.fullName.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.id.toLowerCase() === q);
}

export interface StudentTimetableRow { id: string; day: LessonSchedule["day"]; start: string; end: string; subject: string; teacherName: string; room: string }

/** A student's full class timetable: same school, own class (and class year), own level or whole-class lessons only. */
export function studentTimetable(
  student: Pick<Student, "classId" | "level_id"> & { tenantId?: string } | undefined,
  tenantId: string | null | undefined,
  classes: readonly Pick<SchoolClass, "id" | "academicYearId">[],
  lessons: readonly LessonSchedule[],
  teachers: readonly Pick<Teacher, "id" | "fullName" | "tenant_id">[],
): StudentTimetableRow[] {
  if (!student || !tenantId || (student.tenantId && student.tenantId !== tenantId)) return [];
  const yearId = classes.find((c) => c.id === student.classId)?.academicYearId;
  return classSchedule(lessons.filter((l) => l.tenant_id === tenantId && (!l.level_id || l.level_id === student.level_id)), student.classId, yearId)
    .map((l) => ({ id: l.id, day: l.day, start: l.start, end: l.end, subject: l.subject, room: l.room,
      teacherName: teachers.find((x) => x.id === l.teacherId && x.tenant_id === tenantId)?.fullName ?? "" }));
}
