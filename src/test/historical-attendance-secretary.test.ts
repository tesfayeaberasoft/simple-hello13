import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { seedData } from "@/stores/db";
import { emptyRecord } from "@/lib/rules/phase3";
import { academicYearDates } from "@/lib/ethiopian-calendar";
import { getHistoricalData } from "@/features/historical-data/services/historicalDataService";
import { filterAttendance, filterDocuments } from "@/features/historical-data/rules/part2Rules";
import { buildHistoryReportEvents } from "@/features/historical-data/rules/reportEvents";
import { buildTimeline } from "@/features/historical-data/rules/timelineRules";
import { readHistorySnapshot, saveHistorySnapshot } from "@/features/historical-data/services/historyCache";

const ctx = { tenantId: "recorded-school", schoolSlug: "recorded-school", role: "manager" as const, userId: "manager" };
function fixture() {
  const source = { ...seedData(), tenantId: ctx.tenantId, tenantSlug: ctx.schoolSlug };
  const student = source.students[0];
  if (!student) throw new Error("Missing fixture student");
  const dates = academicYearDates(2019);
  source.academicYears = [{ id: "year", name: "2019", ...{ startDate: dates.startDate, endDate: dates.endDate }, status: "active" }];
  source.students = [{ ...student, id: "student", tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, fullName: "የተመዘገበ ተማሪ", enrollments: [] }];
  source.classes = [];
  source.transactions = []; source.assets = []; source.roleHolders = []; source.leadershipAssignments = []; source.departmentMembers = []; source.devProjects = [];
  source.attendanceSessions = [{ id: "session", classId: "class", academicYearId: "year", date: "2026-12-08", sessionName: "ክትትል", recordedBy: "manager", createdAt: "2026-12-08T10:00:00Z", source: "membership", records: [{ studentId: "student", status: "late" }] }];
  source.phase3Records = [{ ...emptyRecord("document", ctx.tenantId, "document"), title: "የጸሐፊ ሰነድ", date: "2026-12-08", category: "letter", body: "የተቀመጠ ሰነድ", confidential: true, status: "completed", authorId: "secretary" }, { ...emptyRecord("minutes", ctx.tenantId, "minutes"), title: "ቃለ ጉባኤ", date: "2026-12-08" }];
  return source;
}
describe("recorded attendance and Secretary history in a newly registered school", () => {
  it("shows saved attendance with all-years and active-year filters without an enrollment", () => {
    const data = getHistoricalData(ctx, [], fixture());
    expect(filterAttendance(data.attendance ?? [], { calendar: "ethiopian" })).toHaveLength(1);
    expect(filterAttendance(data.attendance ?? [], { calendar: "ethiopian", academicYear: 2019 })[0]).toMatchObject({ personId: "student", status: "late", tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false });
    expect(filterAttendance(data.attendance ?? [], { calendar: "ethiopian", academicYear: 2018 })).toEqual([]);
    expect(data.trends.find(t => t.academicYear === 2019)?.attendanceRate).toBe(100);
  });
  it("projects Secretary documents and minutes with body, confidentiality and versions", () => {
    const source = fixture();
    const doc = source.phase3Records[0];
    if (!doc) throw new Error("Missing document");
    doc.version = 2;
    doc.versions = [{ version: 1, body: "የመጀመሪያ ሰነድ", url: "", attachmentKey: "", createdAt: "2026-12-07", authorId: "secretary" }];
    const data = getHistoricalData(ctx, [], source);
    expect(filterDocuments(data.documents ?? [], { calendar: "ethiopian", academicYear: 2019 })).toHaveLength(2);
    expect(data.documents?.find(d => d.id === "live-document")).toMatchObject({ department: "secretary", type: "letter", confidential: true, status: "archived", versions: [{ number: 1, body: "የመጀመሪያ ሰነድ" }, { number: 2, body: "የተቀመጠ ሰነድ" }] });
    expect(getHistoricalData({ ...ctx, role: "secretary" }, [], source).documents).toHaveLength(2);
    expect(getHistoricalData({ ...ctx, role: "education_head" }, [], source).documents).toEqual([]);
  });
  it("derives available years from recorded dates when no academic year exists", () => {
    const source = fixture(); source.academicYears = [];
    const data = getHistoricalData(ctx, [], source);
    expect(data.academicYears.map(y => y.year)).toContain(2019);
    expect(filterAttendance(data.attendance ?? [], { calendar: "ethiopian", academicYear: 2019 })).toHaveLength(1);
    expect(filterDocuments(data.documents ?? [], { calendar: "gregorian", academicYear: 2019 })).toHaveLength(2);
  });
  it("rejects foreign stamps, foreign people, and switched school containers", () => {
    const source = fixture();
    source.attendanceSessions.push({ ...source.attendanceSessions[0], id: "foreign", tenant_id: "foreign" } as typeof source.attendanceSessions[number]);
    source.attendanceSessions[0]?.records.push({ studentId: "foreign-person", status: "present" });
    source.students.push({ ...source.students[0], id: "foreign-person", tenantId: "foreign" } as typeof source.students[number]);
    source.phase3Records.push({ ...emptyRecord("document", "foreign", "foreign"), date: "2026-12-08" });
    source.phase3Records.push({ ...emptyRecord("document", ctx.tenantId, "foreign-slug"), date: "2026-12-08", schoolSlug: "foreign" } as typeof source.phase3Records[number]);
    const data = getHistoricalData(ctx, [], source);
    expect(data.attendance).toHaveLength(1); expect(data.documents).toHaveLength(2);
    for (const changed of [{ ...source, tenantId: "foreign" }, { ...source, tenantSlug: "foreign" }]) {
      expect(getHistoricalData(ctx, [], changed).attendance ?? []).toEqual([]);
      expect(getHistoricalData(ctx, [], changed).documents ?? []).toEqual([]);
    }
  });
  it("includes each attendance and document event exactly once in timeline and reports", () => {
    const data = getHistoricalData(ctx, [], fixture());
    for (const events of [buildTimeline(data), buildHistoryReportEvents(data)]) {
      expect(events.filter(e => e.kind === "attendance")).toHaveLength(1);
      expect(events.filter(e => e.kind === "document")).toHaveLength(2);
    }
  });
  it("retains authorized recorded rows in IndexedDB without sharing another school's cache", async () => {
    const data = getHistoricalData(ctx, [], fixture());
    await saveHistorySnapshot(ctx, data);
    const restored = await readHistorySnapshot(ctx);
    expect(restored?.data.attendance).toEqual(data.attendance);
    expect(restored?.data.documents).toEqual(data.documents);
    expect(await readHistorySnapshot({ ...ctx, schoolSlug: "foreign" })).toBeNull();
  });
});