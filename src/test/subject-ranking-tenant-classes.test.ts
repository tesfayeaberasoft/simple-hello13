import { describe, expect, it } from "vitest";
import { finalScore, rankSubject, teacherCanEnterScore, teacherSubjects } from "@/lib/rules/education";
import { tenantSeedData } from "@/stores/db";
import type { Assessment, LessonSchedule, SchoolClass, Student, Teacher, User } from "@/types/models";

const T = "school-new";
const user: User = { id: "u1", role: "teacher", username: "u1", fullName: "u1", email: "", phone: "", active: true, failedLogins: 0, createdAt: "2026-01-01", tenantId: T };
const cls: SchoolClass = { id: "c1", name: "ቀዳማይ", level: "", academicYearId: "y", teacherIds: ["u1"], room: "", schedule: "", color: "brand" };
const other: SchoolClass = { ...cls, id: "c2", teacherIds: [] };
const teacher: Teacher = { id: "t1", tenant_id: T, userId: "u1", fullName: "መ", code: "1", phone: "", gender: "M", status: "active", classIds: ["c1"], joinDate: "2026-01-01" };
const L = (id: string, subject: string, teacherId = "t1", classId = "c1"): LessonSchedule => ({ id, tenant_id: T, classId, academicYearId: "y", teacherId, subject, day: "sun", start: "08:00", end: "09:00", room: "" });
const a = (studentId: string, subject: string, coursework: number, exam: number): Assessment => ({ id: `${studentId}-${subject}`, tenant_id: T, classId: "c1", academicYearId: "y", studentId, subject, coursework, exam });

describe("1. new schools start without default classes", () => {
  it("seeds no classes for a newly registered non-demo school", () => {
    const d = tenantSeedData({ id: T, slug: "new-school", schoolName: "አዲስ" });
    expect(d.classes).toEqual([]);
  });
});

describe("2. per-subject ranking out of 100", () => {
  it("ranks each subject alone, ignoring other subjects", () => {
    const list = [a("s1", "ግዕዝ", 40, 50), a("s2", "ግዕዝ", 30, 40), a("s2", "ሥርዓት", 40, 60), a("s1", "ሥርዓት", 10, 10)];
    expect(rankSubject(list, "c1", "y", "ግዕዝ").map((r) => [r.studentId, r.score, r.rank])).toEqual([["s1", 90, 1], ["s2", 70, 2]]);
    expect(rankSubject(list, "c1", "y", "ሥርዓት").map((r) => [r.studentId, r.score, r.rank])).toEqual([["s2", 100, 1], ["s1", 20, 2]]);
  });
  it("normalizes custom components to 100 and shares equal ranks", () => {
    const custom = { ...a("s3", "ግዕዝ", 0, 0), items: [{ id: "i", label: "x", score: 9, max: 10 }] };
    expect(finalScore(custom)).toBe(90);
    expect(rankSubject([a("s1", "ግዕዝ", 40, 50), custom], "c1", "y", "ግዕዝ").map((r) => r.rank)).toEqual([1, 1]);
  });
});

describe("3/4. teacher sees only own class and assigned subjects", () => {
  const lessons = [L("l1", "ግዕዝ"), L("l2", "ሥርዓት"), L("l3", "ታሪክ", "t2"), L("l4", "ቅዳሴ", "t1", "c2")];
  it("lists every subject assigned by the education department for that class", () => {
    expect(teacherSubjects(user, [teacher], [cls, other], lessons, "c1", "y")).toEqual(["ግዕዝ", "ሥርዓት"]);
    expect(teacherSubjects(user, [teacher], [cls, other], [L("l1", "ግዕዝ")], "c1", "y")).toEqual(["ግዕዝ"]);
  });
  it("blocks other teachers' subjects and unassigned classes", () => {
    const student = { id: "s1", status: "active", level_id: undefined, enrollments: [{ classId: "c1", academicYearId: "y", status: "enrolled" }] } as unknown as Student;
    const base = { classId: "c1", studentId: "s1", academicYearId: "y" };
    expect(teacherCanEnterScore(user, [teacher], [cls, other], [student], lessons, { ...base, subject: "ግዕዝ" })).toBe(true);
    expect(teacherCanEnterScore(user, [teacher], [cls, other], [student], lessons, { ...base, subject: "ታሪክ" })).toBe(false);
    expect(teacherCanEnterScore(user, [teacher], [cls, other], [student], lessons, { ...base, classId: "c2", subject: "ቅዳሴ" })).toBe(false);
  });
});
