import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { buildReport, reportDepartments, reportWindow, REPORT_KINDS, type ReportData, type ReportFilter } from "@/lib/rules/reports";
import { formatReportCell, reportBlob, reportWorkbook, triggerReportPrint } from "@/lib/report-export";
import { csvText, parseCsv } from "@/lib/export";
import { workspaceAllows } from "@/lib/rules/phase3";
import type { User } from "@/types/models";

const scope = { tenantId: "school-a", slug: "a" };
const user = (role: User["role"], patch: Partial<User> = {}) => ({ id: `u-${role}`, fullName: role, role, active: true, tenantId: "school-a", schoolSlug: "a", ...patch }) as User;
const st = (id: string, classId: string, level: string, joinDate: string, status = "active", tenantId = "school-a") =>
  ({ id, code: id.toUpperCase(), fullName: `ተማሪ ${id}`, classId, level_id: level, joinDate, status, tenantId, enrollments: [] });
const db = {
  tenantId: "school-a", tenantSlug: "a", settings: { schoolName: "ሀ ሰንበት ትምህርት ቤት" },
  classes: [{ id: "c1", name: "ቀዳማይ", sublevels: [{ id: "l1", name: "ደረጃ 1" }, { id: "l2", name: "ደረጃ 2" }] }, { id: "c2", name: "ካልዓይ", sublevels: [] }],
  students: [st("s1", "c1", "l1", "2026-01-10"), st("s2", "c1", "l2", "2026-02-15"), st("s3", "c2", "", "2026-05-01"), st("s4", "c1", "l1", "2026-11-20", "inactive"), st("x1", "c1", "l1", "2026-01-12", "active", "school-b")],
  attendanceSessions: [], assessments: [], academicYears: [], transactions: [], assets: [], assetIssues: [], assetMaintenance: [], phase3Records: [],
} as unknown as ReportData;
const f = (patch: Partial<ReportFilter> = {}): ReportFilter => ({ department: "membership", kind: "students", period: "annual", year: 2026, segment: 1, classId: "", levelId: "", status: "", ...patch });
const run = (patch: Partial<ReportFilter> = {}, who = user("school_manager")) => buildReport(db, who, scope, f(patch), "2026-11-29");

describe("Phase 4 report access", () => {
  it("school manager sees every department; heads only their own", () => {
    expect(reportDepartments("school_manager")).toEqual(Object.keys(REPORT_KINDS));
    expect(reportDepartments("membership_head")).toEqual(["membership"]);
    expect(reportDepartments("finance_head")).toEqual(["finance"]);
    expect(reportDepartments("mezmur_head")).toEqual(["mezmur"]);
    expect(reportDepartments("student")).toEqual([]);
  });
  it("a head cannot build another department's report", () => {
    expect(run({ department: "finance", kind: "transactions" }, user("membership_head"))).toBeNull();
    expect(run({}, user("membership_head"))).not.toBeNull();
  });
  it("refuses another school's session or a mismatched tenant", () => {
    expect(run({}, user("school_manager", { tenantId: "school-b" }))).toBeNull();
    expect(buildReport({ ...db, tenantSlug: "b" }, user("school_manager"), scope, f(), "x")).toBeNull();
  });
  it("never includes another school's students", () => {
    expect(run()!.rows.map((r) => r[0])).not.toContain("X1");
  });
  it("heads keep their own workspace guard", () => {
    expect(workspaceAllows("mezmur_head", "/a/mezmur")).toBe(true);
    expect(workspaceAllows("mezmur_head", "/a/finance")).toBe(false);
  });
});

describe("Phase 4 periods", () => {
  it.each([
    ["monthly", 2, "2026-02-01", "2026-02-28"], ["quarterly", 2, "2026-04-01", "2026-06-30"],
    ["semiannual", 2, "2026-07-01", "2026-12-31"], ["annual", 1, "2026-01-01", "2026-12-31"],
  ] as const)("%s segment %i spans %s to %s", (period, segment, from, to) => {
    expect(reportWindow(period, 2026, segment)).toMatchObject({ from, to });
  });
  it("rejects segments beyond the period", () => {
    expect(reportWindow("quarterly", 2026, 5)).toBeNull();
    expect(reportWindow("semiannual", 2026, 3)).toBeNull();
  });
  it("filters rows by the chosen window", () => {
    expect(run({ period: "monthly", segment: 1 })!.rows.length).toBe(1);
    expect(run({ period: "quarterly", segment: 1 })!.rows.length).toBe(2);
    expect(run({ period: "semiannual", segment: 1 })!.rows.length).toBe(3);
    expect(run()!.rows.length).toBe(4);
  });
});

describe("Phase 4 class, level and status filters", () => {
  it("narrows by class then level", () => {
    expect(run({ classId: "c1" })!.rows.length).toBe(3);
    expect(run({ classId: "c1", levelId: "l2" })!.rows.length).toBe(1);
  });
  it("rejects a level that is not in the class", () => {
    expect(run({ classId: "c2", levelId: "l1" })).toBeNull();
  });
  it("filters by status and counts in the summary", () => {
    const r = run({ status: "inactive" })!;
    expect(r.rows.length).toBe(1);
    expect(r.summary[0]?.value).toBe(1);
  });
});

describe("Phase 4 exports", () => {
  it("formats report metadata and date cells in the Ethiopian calendar", () => {
    const report = run()!;
    const sheet = reportWorkbook(report).Sheets[reportWorkbook(report).SheetNames[0]!]!;
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 });
    const values = rows.flat().filter((value): value is string => typeof value === "string");
    expect(values.some((value) => /^\d{4}-\d{2}-\d{2}/.test(value))).toBe(false);
    expect(values.some((value) => value.endsWith("ዓ.ም"))).toBe(true);
    expect(formatReportCell("2026-09-11T12:00:00Z")).toBe("መስከረም 1 ቀን 2019 ዓ.ም");
  });
  it("Excel workbook holds metadata, headers and every row", () => {
    const r = run()!;
    const sheet = reportWorkbook(r).Sheets[reportWorkbook(r).SheetNames[0]!]!;
    const aoa = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 });
    expect(aoa.some((row) => row[1] === r.school)).toBe(true);
    expect(aoa.filter((row) => String(row[0]).startsWith("S")).length).toBe(4);
  });
  it("keeps Amharic headers and all report rows in UTF-8 CSV and XLSX downloads", () => {
    const report = run()!;
    const csvRows = parseCsv(csvText(report.headers, report.rows));
    expect(csvRows[0]).toEqual(report.headers);
    expect(csvRows).toHaveLength(report.rows.length + 1);
    expect(csvRows[1]?.[1]).toContain("ተማሪ");
    expect(reportBlob(report).type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });
  it("empty reports cannot export to Excel or PDF", () => {
    const empty = run({ period: "monthly", segment: 3 })!;
    expect(empty.rows.length).toBe(0);
    expect(() => reportWorkbook(empty)).toThrow();
    let printed = false;
    expect(triggerReportPrint(empty, () => { printed = true; })).toBe(false);
    expect(printed).toBe(false);
    expect(triggerReportPrint(run()!, () => { printed = true; })).toBe(true);
    expect(printed).toBe(true);
  });
});
