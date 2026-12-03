import { beforeEach, describe, expect, it, vi } from "vitest";
import { navFor } from "@/components/layout/nav-config";
import { assignedClassesForTeacher, canAssignTeachers, classSchedule, finalScore, rankClass, searchRoster, teacherCanEnterScore, validScore } from "@/lib/rules/education";
import { credentialError, staffUsers } from "@/lib/rules/accounts";
import { checkTenantLogin, inTenant } from "@/lib/rules/login";
import { submitOrQueue, useSyncQueue } from "@/lib/sync-queue";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { useTenant } from "@/stores/tenant";
import * as seed from "@/data/mock";
import type { Assessment, LessonSchedule, SchoolClass, Student, Teacher, User } from "@/types/models";

const tenant = { id: "school-baja", slug: "baja" };
const account = (id: string, role: User["role"]): User => ({ id, role, username: id, fullName: id, email: "", phone: "", active: true, failedLogins: 0, createdAt: "2026-01-01", tenantId: tenant.id, schoolSlug: tenant.slug });
const manager = account("chair", "school_manager");
const head = account("education", "education_head");
const user: User = { ...account("teacher", "teacher"), classIds: ["c1"] };
const cls: SchoolClass = { id: "c1", name: "ሕፃናት", level: "", academicYearId: "year", teacherIds: [user.id], sublevels: [{ id: "a", name: "ሀ" }, { id: "b", name: "ለ" }], room: "", schedule: "", color: "brand" };
const teacher: Teacher = { id: "t1", tenant_id: tenant.id, userId: user.id, fullName: "መምህር", code: "መም-001", phone: "", gender: "M", status: "active", classIds: [cls.id], levelKeys: ["c1:a"], joinDate: "2026-01-01" };
const lesson: LessonSchedule = { id: "l1", tenant_id: tenant.id, classId: cls.id, academicYearId: "year", teacherId: teacher.id, subject: "ግዕዝ", level_id: "a", day: "sun", start: "08:00", end: "09:00", room: "ሀ" };
const studentSeed = seed.students[0];
if (!studentSeed) throw new Error("Missing student fixture");
const student: Student = { ...studentSeed, id: "s1", fullName: "ሳሙኤል ታደሰ", code: "SS-001", classId: cls.id, level_id: "a", status: "active", tenantId: tenant.id, schoolSlug: tenant.slug, enrollments: [{ classId: cls.id, academicYearId: "year", status: "enrolled" }] };
const score: Omit<Assessment, "id" | "tenant_id"> = { classId: cls.id, studentId: student.id, academicYearId: "year", level_id: "a", subject: lesson.subject, coursework: 30, exam: 50 };
const signIn = (actor: User) => useAuth.getState().setSession(actor.id, "test-session", tenant.slug);

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  useAuth.getState().clear();
  const school = useTenant.getState().getSchool(tenant.slug);
  if (!school) throw new Error("Missing school fixture");
  useDb.getState().activateTenant(school);
  useDb.setState({ users: [manager, head, user], teachers: [teacher], classes: [cls], students: [student], lessonSchedules: [lesson], assessments: [], academicYears: [{ id: "year", name: "ዘመን", status: "active", startDate: "2026-01-01", endDate: "2027-01-01" }] });
  useSyncQueue.getState().reset();
  signIn(user);
});

describe("1. teacher class schedules without a timetable menu", () => {
  it("keeps class access and removes standalone timetable destinations", () => {
    const menu = navFor("teacher");
    expect(menu.some((item) => item.to === "/classes")).toBe(true);
    expect(menu.some((item) => item.tab === "timetable" || item.key === "t-schedule")).toBe(false);
  });
  it("returns only the selected class/year schedule with day, times, lesson and level", () => {
    const other = { ...lesson, id: "foreign", classId: "c2" };
    expect(classSchedule([other, { ...lesson, id: "old", academicYearId: "old" }, lesson], "c1", "year")).toEqual([lesson]);
    expect(classSchedule([lesson], "c1", "year")[0]).toMatchObject({ day: "sun", start: "08:00", end: "09:00", subject: "ግዕዝ", level_id: "a" });
  });
});

describe("2. teacher score corrections", () => {
  it("updates the existing score identity and recalculates totals and ranking", () => {
    const first = useDb.getState().saveAssessment(score);
    if (!first.ok) throw new Error(first.error);
    useDb.setState({ assessments: [...useDb.getState().assessments, { ...first.value, id: "s2-score", studentId: "s2", coursework: 35, exam: 50 }] });
    expect(rankClass(useDb.getState().assessments, "c1", "year")[0]?.studentId).toBe("s2");
    const updated = useDb.getState().saveAssessment({ ...score, coursework: 40, exam: 55 });
    if (!updated.ok) throw new Error(updated.error);
    expect(updated.value.id).toBe(first.value.id);
    expect(useDb.getState().assessments).toHaveLength(2);
    expect(finalScore(updated.value)).toBe(95);
    expect(rankClass(useDb.getState().assessments, "c1", "year")[0]).toMatchObject({ studentId: "s1", average: 95, rank: 1 });
  });
  it("queues corrections offline, reads them back immediately, and replays without duplicate scores", async () => {
    expect(useDb.getState().saveAssessment(score).ok).toBe(true);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(await submitOrQueue({ kind: "assessment_save", data: { ...score, coursework: 40, exam: 60 } }, "score")).toEqual({ ok: true, queued: true });
    expect(useDb.getState().assessments).toHaveLength(1);
    expect(useDb.getState().assessments[0]?.exam).toBe(60);
    expect(useSyncQueue.getState().items[0]).toMatchObject({ tenant_id: tenant.id, school_slug: tenant.slug, user_id: user.id, sync_status: "pending" });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 1, failed: 0 });
    expect(useDb.getState().assessments).toHaveLength(1);
  });
  it("rejects scores from other classes, subjects, years and sublevels", () => {
    for (const patch of [{ classId: "c2" }, { subject: "ሌላ" }, { academicYearId: "old" }, { level_id: "b" }]) expect(useDb.getState().saveAssessment({ ...score, ...patch }).ok).toBe(false);
    const otherStudent = { ...student, level_id: "b" };
    const { level_id: _level, ...withoutLevel } = score;
    expect(teacherCanEnterScore(user, [teacher], [cls], [otherStudent], [lesson], withoutLevel)).toBe(false);
  });
});

describe("3. education-head-only assignments", () => {
  it("allows only education_head, including rejecting the legacy chairperson alias", () => {
    expect(canAssignTeachers("education_head")).toBe(true);
    for (const role of ["school_manager", "manager", "teacher"]) expect(canAssignTeachers(role)).toBe(false);
    signIn(manager);
    expect(useDb.getState().saveTeacher(teacher).ok).toBe(false);
    expect(useDb.getState().saveSchedule(lesson).ok).toBe(false);
    expect(useDb.getState().saveClass({ ...cls, teacherIds: [] }).ok).toBe(false);
    expect(useDb.getState().saveClass({ ...cls, room: "አዲስ" }).ok).toBe(true);
    expect(useDb.getState().removeSchedule(lesson.id).ok).toBe(false);
  });
  it("mirrors changed assignments and does not preserve access through stale account/class links", () => {
    signIn(head);
    expect(useDb.getState().saveTeacher({ ...teacher, classIds: [], levelKeys: [] }).ok).toBe(true);
    expect(useDb.getState().users.find((u) => u.id === user.id)?.classIds).toEqual([]);
    expect(useDb.getState().classes[0]?.teacherIds).toEqual([]);
    expect(assignedClassesForTeacher(user, [{ ...teacher, classIds: [] }], [cls])).toEqual([]);
  });
});

describe("4. searchable students and flexible assessment points", () => {
  it("finds students by name, code or id", () => {
    expect(searchRoster([student], "ሳሙኤል")).toEqual([student]);
    expect(searchRoster([student], "ss-001")).toEqual([student]);
    expect(searchRoster([student], "s1")).toEqual([student]);
    expect(searchRoster([student], "missing")).toEqual([]);
  });
  it("supports individual 10, 15, 20 and 30 point assessments and normalizes to 100", () => {
    const items = [10, 15, 20, 30].map((max, index) => ({ id: String(index), label: `ምዘና ${index}`, max, score: max * 0.8 }));
    const input = { ...score, coursework: 60, exam: 0, items };
    expect(validScore(input)).toBe(true);
    expect(finalScore(input)).toBe(80);
    expect(useDb.getState().saveAssessment(input).ok).toBe(true);
    expect(useDb.getState().assessments[0]?.items?.map((item) => item.max)).toEqual([10, 15, 20, 30]);
    expect(validScore({ ...input, items: [{ id: "bad", label: "ምዘና", max: 10, score: 11 }] })).toBe(false);
  });
});

describe("5. pending teachers and chairperson-assigned credentials", () => {
  const register = () => {
    signIn(head);
    const result = useDb.getState().saveTeacher({ fullName: "አዲስ መምህር", phone: "", gender: "F", status: "active", classIds: ["c1"], joinDate: "2026-01-01" });
    if (!result.ok || !result.value.userId) throw new Error("Teacher registration failed");
    return result.value.userId;
  };
  it("creates a tenant-owned pending staff account, which the head cannot activate with credentials", () => {
    const id = register();
    expect(staffUsers(useDb.getState().users).find((u) => u.id === id)).toMatchObject({ role: "teacher", credentialsPending: true, active: false, tenantId: tenant.id, schoolSlug: tenant.slug });
    expect(useDb.getState().setUserCredentials(id, "new.teacher", "Test-9876").ok).toBe(false);
    expect(useDb.getState().resetPassword(id)).toBe("");
  });
  it("lets the chairperson set and reset credentials; old passwords and other schools cannot sign in", () => {
    const id = register();
    signIn(manager);
    expect(useDb.getState().setUserCredentials(id, "New.Teacher", "Test-9876").ok).toBe(true);
    const login = (password: string, school = tenant) => checkTenantLogin({ users: useDb.getState().users, students: [], username: "new.teacher", password, tenant: school, fallbackPassword: "demo", maxFailed: 5, newId: () => "new", today: "2026-01-01" });
    expect(login("Test-9876").ok).toBe(true);
    expect(login("Test-9876", { id: "other", slug: "other" }).ok).toBe(false);
    expect(useDb.getState().setUserCredentials(id, "new.teacher", "Reset-123").ok).toBe(true);
    expect(login("Test-9876").ok).toBe(false);
    expect(login("Reset-123").ok).toBe(true);
    expect(credentialError(useDb.getState().users, id, "chair", "Reset-123")).toBe("username_taken");
    expect(credentialError(useDb.getState().users, id, "new.teacher", "123")).toBe("password_short");
  });
  it("rejects a school mismatch in either identifier or the active session", () => {
    expect(inTenant({ tenantId: tenant.id, schoolSlug: "other" }, tenant)).toBe(false);
    signIn(head);
    useAuth.setState({ tenantSlug: "other" });
    expect(useDb.getState().saveTeacher(teacher).ok).toBe(false);
    signIn(manager);
    useAuth.setState({ tenantSlug: "other" });
    expect(useDb.getState().setUserCredentials(user.id, "teacher", "Test-9876").ok).toBe(false);
  });
});