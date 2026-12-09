import { beforeEach, describe, expect, it } from "vitest";
import { SESSION_DAYS, weekdayOfDate, validSessionTime, manualSessionName, attendanceScheduleOptions } from "@/lib/rules/attendance";
import { seedData, useDb } from "@/stores/db";
import { useAuth } from "@/stores/auth";
import { todayIso, academicYearDates, isoToEth } from "@/lib/ethiopian-calendar";
import { t } from "@/i18n";
import type { AttendanceInput } from "@/services/api";

function setup() {
  const seed = seedData(), date = todayIso(), dates = academicYearDates(isoToEth(date).year);
  const user = { ...seed.users[0]!, id: "membership", role: "membership_head" as const, tenantId: "session-school", schoolSlug: "session-school", active: true };
  useDb.setState({ ...seed, tenantId: "session-school", tenantSlug: "session-school", historyMutations: [], users: [user], academicYears: [{ id: "year", name: "2019", startDate: dates.startDate, endDate: dates.endDate, status: "active" }], classes: [{ id: "class", academicYearId: "year", name: "ክፍል", level: "", teacherIds: [], room: "", schedule: "", color: "brand" }], attendanceSessions: [], lessonSchedules: [], students: [{ ...seed.students[0]!, id: "member", tenantId: "session-school", schoolSlug: "session-school", status: "active", classId: "class", enrollments: [{ academicYearId: "year", classId: "class", status: "enrolled" }] }] });
  useAuth.getState().setSession(user.id, "test-session", "session-school");
  const day = weekdayOfDate(date);
  if (!day) throw new Error("Invalid fixture date");
  return { classId: "membership:all", academicYearId: "year", date, day, time: "09:30", sessionName: manualSessionName(day, "09:30", t.phase2.education.days), source: "membership", records: [{ studentId: "member", status: "present" }] } satisfies AttendanceInput;
}
beforeEach(() => { localStorage.clear(); useAuth.getState().clear(); });
describe("attendance session controls and scoped saving", () => {
  it("provides Monday through Sunday in order and derives the auto-filled date's weekday", () => {
    expect(SESSION_DAYS).toEqual(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
    expect(weekdayOfDate("2026-12-07")).toBe("mon"); expect(weekdayOfDate("2026-12-13")).toBe("sun");
    expect(SESSION_DAYS).toContain(weekdayOfDate(todayIso()));
  });
  it("accepts only HH:MM time-picker values", () => {
    expect(validSessionTime("00:00")).toBe(true); expect(validSessionTime("23:59")).toBe(true);
    for (const value of ["24:00", "12:60", "9:30", ""]) expect(validSessionTime(value)).toBe(false);
  });
  it("saves a manual session without requiring a weekly program and replays idempotently", () => {
    const input = { ...setup(), clientUuid: "same-write" };
    expect(useDb.getState().submitAttendance(input).ok).toBe(true);
    expect(useDb.getState().submitAttendance(input).ok).toBe(true);
    expect(useDb.getState().attendanceSessions).toHaveLength(1);
    expect(useDb.getState().attendanceSessions[0]).toMatchObject({ day: input.day, time: "09:30", source: "membership", recordedBy: "membership" });
  });
  it("offers only the selected year's weekly programs on that weekday", () => {
    setup();
    const lesson = { id: "lesson", tenant_id: "session-school", academicYearId: "year", classId: "class", teacherId: "teacher", day: "tue" as const, start: "09:00", end: "10:00", subject: "ትምህርት", room: "" };
    expect(attendanceScheduleOptions([lesson, { ...lesson, id: "old", academicYearId: "old" }], "membership:all", "year", "2026-12-08", "membership").map(l => l.id)).toEqual(["lesson"]);
  });
  it("blocks stale school sessions and unauthorized students without saving", () => {
    const input = setup(); useAuth.getState().setTenantSlug("foreign");
    expect(useDb.getState().submitAttendance(input).ok).toBe(false);
    useAuth.getState().setTenantSlug("session-school");
    useDb.setState({ users: useDb.getState().users.map(u => ({ ...u, role: "student" })) });
    expect(useDb.getState().submitAttendance(input).ok).toBe(false);
    expect(useDb.getState().attendanceSessions).toEqual([]);
  });
});

it('rejects mixed-year records and a mismatched selected year before saving attendance', () => {
  const input = setup();
  const member = useDb.getState().students[0];
  if (!member) throw new Error('Missing fixture student');
  useDb.setState({ students: [member, { ...member, id: 'future', enrollments: [{ academicYearId: '2020', classId: 'future-class', status: 'enrolled' }] }] });
  expect(useDb.getState().submitAttendance({ ...input, records: [...input.records, { studentId: 'future', status: 'present' }] }).ok).toBe(false);
  expect(useDb.getState().submitAttendance({ ...input, classId: 'class', academicYearId: '2020' }).ok).toBe(false);
  expect(useDb.getState().attendanceSessions).toHaveLength(0);
  expect(useDb.getState().submitAttendance(input).ok).toBe(true);
  expect(useDb.getState().attendanceSessions[0]?.records.map(row => row.studentId)).toEqual(['member']);
});
