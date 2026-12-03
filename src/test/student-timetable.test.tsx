import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { studentTimetable } from "@/lib/rules/education";
import { TimetableDialogButton, TimetableList } from "@/components/students/StudentTimetable";
import type { LessonSchedule } from "@/types/models";

afterEach(cleanup);
const lesson = (p: Partial<LessonSchedule>): LessonSchedule => ({ id: "l", tenant_id: "a", academicYearId: "y1", classId: "c1", teacherId: "t1", subject: "ሥርዓተ ቅዳሴ", day: "sat", start: "14:00", end: "15:00", room: "ክፍል 3", ...p });
const lessons = [
  lesson({ id: "1", day: "sun", start: "09:00", end: "10:00", subject: "መዝሙር", teacherId: "t2", room: "አዳራሽ" }),
  lesson({ id: "2" }),
  lesson({ id: "3", tenant_id: "b", subject: "የሌላ ት/ቤት" }),
  lesson({ id: "4", classId: "c2", subject: "ሌላ ክፍል" }),
  lesson({ id: "5", level_id: "L2", subject: "ሌላ ደረጃ" }),
  lesson({ id: "6", academicYearId: "y0", subject: "ያለፈ ዓመት" }),
];
const teachers = [{ id: "t1", fullName: "መምህር አበበ", tenant_id: "a" }, { id: "t2", fullName: "መምህርት ሣራ", tenant_id: "a" }];
const classes = [{ id: "c1", academicYearId: "y1" }];
const student = { classId: "c1", level_id: "L1", tenantId: "a" };

describe("student class timetable", () => {
  it("returns only the student's own school, class, year and level lessons with teacher, subject, day, time and place", () => {
    const rows = studentTimetable(student, "a", classes, lessons, teachers);
    expect(rows.map((r) => r.id)).toEqual(["1", "2"]);
    expect(rows[0]).toMatchObject({ subject: "መዝሙር", teacherName: "መምህርት ሣራ", day: "sun", start: "09:00", end: "10:00", room: "አዳራሽ" });
  });
  it("shows nothing for another school's session", () => {
    expect(studentTimetable(student, "b", classes, lessons, teachers)).toEqual([]);
  });
  it("renders every column on the student page", () => {
    render(<TimetableList rows={studentTimetable(student, "a", classes, lessons, teachers)} />);
    for (const text of ["መምህርት ሣራ", "መዝሙር", "እሑድ", "09:00–10:00", "አዳራሽ"]) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });
  it("opens the full schedule in a modal from the dashboard button", () => {
    render(<TimetableDialogButton rows={studentTimetable(student, "a", classes, lessons, teachers)} className="student-hero-action" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "የክፍል መርሐ-ግብር" })).toHaveClass("student-hero-action");
    fireEvent.click(screen.getByRole("button", { name: "የክፍል መርሐ-ግብር" }));
    const dialog = screen.getByRole("dialog");
    for (const text of ["መምህር አበበ", "ሥርዓተ ቅዳሴ", "ቅዳሜ", "14:00–15:00", "ክፍል 3"]) expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0);
  });
});
