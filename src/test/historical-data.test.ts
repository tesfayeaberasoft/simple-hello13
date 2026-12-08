import { describe, expect, it } from "vitest";
import { buildMockHistoricalData } from "@/features/historical-data/data/mockHistoricalData";
import { filterDataset, filterDepartments, filterEducation, filterLeadership, filterStudents, formatHistoryDate, historicalAccess, scopeDataset, yearLabel } from "@/features/historical-data/rules/historicalRules";
import { academicYearDates, ethToIso } from "@/lib/ethiopian-calendar";
import { getHistoricalData } from "@/features/historical-data/services/historicalDataService";
import type { Role } from "@/types/models";

const raw = buildMockHistoricalData("school-baja", "baja");
const context = (role: Role) => ({ tenantId: "school-baja", schoolSlug: "baja", role });

describe("historical data access", () => {
  it.each(["manager", "school_manager"] as Role[])("%s receives every category", (role) => {
    expect(historicalAccess(role)).toEqual({ categories: ["students", "education", "leadership", "departments", "finance", "attendance", "assets", "documents", "closing", "audit"], departments: null });
  });

  it("keeps financial history out of the secretary workspace", () => {
    expect(historicalAccess("secretary")).toEqual({ categories: ["students", "education", "leadership", "departments", "attendance", "assets", "documents", "closing"], departments: null });
  });

  it("membership and education heads receive only their specified student/class access", () => {
    expect(historicalAccess("membership_head").categories).toEqual(["students", "leadership", "departments", "attendance", "documents"]);
    expect(historicalAccess("education_head").categories).toEqual(["students", "education", "leadership", "departments", "attendance", "documents"]);
    expect(historicalAccess("finance_head").categories).toEqual(["leadership", "departments", "finance", "attendance", "documents", "closing"]);
  });

  it.each(["student", "teacher", "department_member", undefined] as const)("denies %s", (role) => {
    expect(historicalAccess(role).categories).toEqual([]);
  });

  it("scopes an active Asset student head to asset history only", () => {
    const access = historicalAccess("student", ["assets"]);
    expect(access).toEqual({ categories: ["leadership", "departments", "assets", "attendance", "documents"], departments: ["assets"] });
    const scoped = scopeDataset(raw, { ...context("student"), ownDepartments: ["assets"] });
    expect(scoped.assets?.length).toBeGreaterThan(0);
    expect(scoped.assets?.every(row => row.tenantId === "school-baja" && row.schoolSlug === "baja" && row.department === "assets")).toBe(true);
    expect(scoped.leadership.every(row => row.department === "assets")).toBe(true);
    expect(scoped.departments.every(row => row.department === "assets")).toBe(true);
    expect(scoped.students).toEqual([]);
    expect(scoped.education).toEqual([]);
    expect(scoped.finance).toEqual([]);
  });

  it("combines only multiple active assignments and removes access when they end", () => {
    const scoped = scopeDataset(raw, { ...context("student"), ownDepartments: ["assets", "finance"] });
    expect(scoped.finance?.length).toBeGreaterThan(0);
    expect(scoped.assets?.every(row => row.department === "assets")).toBe(true);
    expect(scoped.leadership.every(row => ["assets", "finance"].includes(row.department))).toBe(true);
    expect(scoped.students).toEqual([]);
    expect(historicalAccess("student", []).categories).toEqual([]);
  });

  it("keeps department-head records inside their own department", () => {
    const scoped = scopeDataset(raw, context("mezmur_head"));
    expect(scoped.leadership.length).toBeGreaterThan(0);
    expect(scoped.leadership.every((row) => row.department === "mezmur")).toBe(true);
    expect(scoped.departments.every((row) => row.department === "mezmur")).toBe(true);
    expect(scoped.students).toEqual([]);
    expect(scoped.trends).toEqual([]);
  });

  it("returns no records or cross-school aggregate counts for a mismatched tenant", () => {
    const scoped = scopeDataset(raw, { tenantId: "school-other", schoolSlug: "other", role: "manager" });
    expect(scoped.academicYears).toEqual([]);
    expect(scoped.students).toEqual([]);
    expect(scoped.leadership).toEqual([]);
    expect(scoped.departments).toEqual([]);
    expect(scoped.counts).toEqual({ financialReports: 0, archivedDocuments: 0 });
  });

  it("serves demonstration records only to the designated demo school", () => {
    expect(getHistoricalData(context("manager")).students.length).toBeGreaterThan(0);
    expect(getHistoricalData({ tenantId: "school-other", schoolSlug: "other", role: "manager" })).toEqual({
      academicYears: [], students: [], education: [], leadership: [], departments: [], trends: [], counts: { financialReports: 0, archivedDocuments: 0 },
    });
  });

  it.each([
    { tenantId: "school-baja", schoolSlug: "other", role: "school_manager" as const },
    { tenantId: "school-other", schoolSlug: "baja", role: "school_manager" as const },
  ])("requires both ownership fields to match: $tenantId / $schoolSlug", (ctx) => {
    const scoped = scopeDataset(raw, ctx);
    expect(scoped.students).toHaveLength(0);
    expect(scoped.education).toHaveLength(0);
    expect(scoped.leadership).toHaveLength(0);
    expect(scoped.departments).toHaveLength(0);
    expect(scoped.trends).toHaveLength(0);
    expect(scoped.counts).toEqual({ financialReports: 0, archivedDocuments: 0 });
  });

  it("separates all four categories in a mixed two-school response", () => {
    const other = buildMockHistoricalData("school-other", "other");
    const mixed = { ...raw, academicYears: [...raw.academicYears, ...other.academicYears],
      students: [...raw.students, ...other.students], education: [...raw.education, ...other.education],
      leadership: [...raw.leadership, ...other.leadership], departments: [...raw.departments, ...other.departments],
      trends: [...raw.trends, ...other.trends] };
    for (const ctx of [context("school_manager"), { tenantId: "school-other", schoolSlug: "other", role: "school_manager" as const }]) {
      const scoped = scopeDataset(mixed, ctx);
      for (const key of ["academicYears", "students", "education", "leadership", "departments", "trends"] as const) {
        expect(scoped[key].length).toBeGreaterThan(0);
        expect(scoped[key].every(row => row.tenantId === ctx.tenantId && row.schoolSlug === ctx.schoolSlug)).toBe(true);
      }
    }
    expect(scopeDataset(mixed, { tenantId: "school-other", schoolSlug: "other", role: "school_manager" }).counts)
      .toEqual({ financialReports: 0, archivedDocuments: 0 });
  });

  it("rejects unowned aggregate totals even when owned detail rows exist", () => {
    const { countScope: _scope, ...unowned } = raw;
    expect(scopeDataset(unowned, context("manager")).counts).toEqual({ financialReports: 0, archivedDocuments: 0 });
    expect(scopeDataset(raw, context("manager")).counts).toEqual({ financialReports: 20, archivedDocuments: 46 });
  });
});

describe("historical periods and filters", () => {
  it("uses actual calendar conversion for academic-year labels", () => {
    expect(yearLabel(2018, "ethiopian")).toBe("2018 ዓ.ም");
    expect(yearLabel(2018, "gregorian")).toBe("2025/26 እ.ኤ.አ");
  });

  it("keeps education records whose academic year overlaps a custom date range", () => {
    const rows = filterEducation(raw.education, { calendar: "gregorian", from: "2024-01-01", to: "2024-01-31" });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.academicYear === 2016)).toBe(true);
    expect(filterEducation(raw.education, { calendar: "gregorian", from: "2035-01-01", to: "2035-01-31" })).toEqual([]);
  });

  it("applies one academic year consistently across dashboard records and trends", () => {
    const filtered = filterDataset(scopeDataset(raw, context("manager")), { calendar: "ethiopian", academicYear: 2014 });
    expect(filtered.academicYears.map((row) => row.year)).toEqual([2014]);
    expect(filtered.trends.map((row) => row.academicYear)).toEqual([2014]);
    expect(filtered.education.every((row) => row.academicYear === 2014)).toBe(true);
    expect(filtered.departments.every((row) => row.academicYear === 2014)).toBe(true);
    expect(filtered.students.every((row) => row.enrollments.some((entry) => entry.academicYear === 2014))).toBe(true);
  });

  it("keeps canonical date filtering unchanged when switching calendars at New Year and leap Pagume", () => {
    expect(ethToIso({ year: 2015, month: 13, day: 6 })).toBe("2023-09-11");
    expect(ethToIso({ year: 2016, month: 1, day: 1 })).toBe("2023-09-12");
    expect(formatHistoryDate("2023-09-11", "ethiopian")).toBe("06/13/2015 ዓ.ም");
    expect(formatHistoryDate("2023-09-11", "gregorian")).toBe("ሴፕቴምበር 11፣ 2023 እ.ኤ.አ");
    const range = { from: "2023-09-12", to: "2024-09-10", academicYear: 2016 };
    const ethiopian = filterDataset(raw, { ...range, calendar: "ethiopian" });
    const gregorian = filterDataset(raw, { ...range, calendar: "gregorian" });
    expect(ethiopian).toEqual(gregorian);
    expect(gregorian.education).toHaveLength(6);
  });

  it("matches combined student identity, enrollment and status filters exactly", () => {
    const student = raw.students.find(row => row.status === "active");
    const enrollment = student?.enrollments.find(row => row.academicYear === 2016);
    if (!student || !enrollment) throw new Error("Missing historical student fixture");
    const filters = { calendar: "ethiopian" as const, query: student.studentCode, academicYear: 2016,
      division: enrollment.division, level: enrollment.level, className: enrollment.className,
      status: "active", from: student.registrationDate, to: student.registrationDate };
    expect(filterStudents(raw.students, filters).map(row => row.id)).toEqual([student.id]);
    expect(filterStudents(raw.students, { ...filters, status: "graduated" })).toEqual([]);
    expect(filterStudents(raw.students, { ...filters, className: "missing-class" })).toEqual([]);
  });

  it("matches a department, activity kind, year, search and date without sibling department records", () => {
    const record = raw.departments.find(row => row.department === "communication" && row.academicYear === 2016);
    if (!record) throw new Error("Missing historical department fixture");
    const filters = { calendar: "gregorian" as const, department: record.department, status: record.type,
      academicYear: 2016, query: record.title, from: record.date, to: record.date };
    expect(filterDepartments(raw.departments, filters).map(row => row.id)).toEqual([record.id]);
    expect(filterDepartments(raw.departments, { ...filters, department: "arts" })).toEqual([]);
  });

  it("filters leadership terms by overlap and current/ended status", () => {
    const dates = academicYearDates(2018);
    const current = filterLeadership(raw.leadership, { calendar: "ethiopian", department: "education", academicYear: 2018,
      status: "current", from: dates.startDate, to: dates.calendarEndDate });
    expect(current).toHaveLength(1);
    expect(current[0]?.endDate).toBeNull();
    expect(filterLeadership(raw.leadership, { calendar: "gregorian", department: "education", status: "ended" })).toHaveLength(1);
  });
});
