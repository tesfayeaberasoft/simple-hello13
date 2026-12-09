import { describe, it, expect } from "vitest";
import { seedData } from "@/stores/db";
import { EMPTY_HISTORY, getHistoricalData } from "@/features/historical-data/services/historicalDataService";
import { withLiveHistory } from "@/features/historical-data/rules/liveHistory";
import { filterStudents, historySummary } from "@/features/historical-data/rules/historicalRules";
import { buildHistoryReportEvents } from "@/features/historical-data/rules/reportEvents";
import { academicYearDates } from "@/lib/ethiopian-calendar";

const ctx = { tenantId: "new-school", schoolSlug: "new-school", role: "manager" as const };
function fixture() {
  const source = { ...seedData(), tenantId: ctx.tenantId, tenantSlug: ctx.schoolSlug };
  const dates = academicYearDates(2019);
  source.academicYears = [{ id: "year-2019", name: "2019", startDate: dates.startDate, endDate: dates.endDate, status: "active" }];
  const original = source.students[0]!;
  source.students = [{ ...original, id: "student", tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, fullName: "የአዲስ ትምህርት ቤት ተማሪ", joinDate: dates.startDate, enrollments: [] }];
  source.classes = []; source.transactions = []; source.roleHolders = []; source.phase3Records = []; source.devProjects = []; source.departmentMembers = []; source.assetIssues = [];
  source.departments = [{ id: "assets-dept", tenant_id: ctx.tenantId, standardKey: "assets", name: "ንብረት", description: "", leaderName: "", color: "", icon: "" }];
  source.leadershipPositions = [{ id: "position", tenant_id: ctx.tenantId, departmentId: "assets-dept", name: "ኃላፊ", active: true, studentRequired: true }];
  source.leadershipAssignments = [{ id: "assignment", tenant_id: ctx.tenantId, studentId: "student", departmentId: "assets-dept", positionId: "position", startDate: dates.startDate, status: "active" }];
  source.assets = [{ id: "asset", code: "A01", name: "መጽሐፍ", categoryId: "books", totalQuantity: 4, damagedQuantity: 0, condition: "good", location: "ቢሮ", unitValue: 25, acquiredDate: dates.startDate, notes: "" }];
  return source;
}
describe("school-owned live historical records", () => {
  it("projects incomplete students without inventing enrollment or registration totals", () => {
    const source = fixture();
    const student = source.students[0];
    if (!student) throw new Error("Missing fixture student");
    for (const key of ["enrollments", "joinDate", "code"]) Reflect.deleteProperty(student, key);
    source.classes = [{ id: "class", academicYearId: "year-2019", name: "ክፍል", level: "", teacherIds: [], room: "", schedule: "", color: "brand" }];
    const data = getHistoricalData(ctx, [], source);
    expect(data.students[0]).toMatchObject({ id: "live-student", enrollments: [], registrationDate: "", studentCode: "" });
    expect(data.education[0]).toMatchObject({ enrolledCount: 0, promotedCount: 0 });
    expect(data.trends[0]?.registrations).toBe(0);
    expect(filterStudents(data.students, { calendar: "ethiopian", academicYear: 2019 })).toEqual([]);
    expect(student).not.toHaveProperty("enrollments");
  });
  it("keeps a dated 2019 registration when its enrollment list is absent", () => {
    const source = fixture();
    const student = source.students[0];
    if (!student) throw new Error("Missing fixture student");
    Reflect.deleteProperty(student, "enrollments");
    const data = getHistoricalData(ctx, [], source);
    expect(filterStudents(data.students, { calendar: "ethiopian", academicYear: 2019 })).toHaveLength(1);
    expect(data.trends[0]?.registrations).toBe(1);
  });
  it("shows 2019 registrations without requiring a class enrollment", () => {
    const data = getHistoricalData(ctx, [], fixture());
    expect(filterStudents(data.students, { calendar: "ethiopian", academicYear: 2019 })).toHaveLength(1);
    expect(data.students[0]?.isSample).toBe(false);
    expect(historySummary(data).students).toBe(1);
  });
  it("projects canonical appointment history and department responsibility", () => {
    const source = fixture();
    source.leadershipAssignments[0] = { ...source.leadershipAssignments[0]!, endDate: "2027-01-01", status: "completed" };
    const data = getHistoricalData(ctx, [], source);
    expect(data.leadership[0]?.endDate).toBe("2027-01-01");
    expect(data.departments[0]?.academicYear).toBe(2019);
    expect(buildHistoryReportEvents(data).map(e => e.kind)).toEqual(expect.arrayContaining(["registration", "leadershipStart", "leadershipEnd", "department", "asset"]));
  });
  it("does not count the legacy mirror of a canonical appointment twice", () => {
    const source = fixture();
    source.roleHolders = [{ id: "mirror", tenant_id: ctx.tenantId, studentId: "student", departmentId: "assets-dept", roleTitle: "ኃላፊ", since: source.academicYears[0]!.startDate, meetingsHeld: 0, meetingsAttended: 0 }];
    expect(getHistoricalData(ctx, [], source).leadership).toHaveLength(1);
  });
  it("preserves registered quantities and dated issue, return, damage and loss events", () => {
    const source = fixture();
    source.assetIssues = [{ id: "issue", assetId: "asset", quantity: 3, recipientName: "ተማሪ", recipientType: "student", issueDate: "2026-12-01", dueDate: "2026-12-08", returnedQuantity: 1, damagedOnReturn: 1, missingOnReturn: 1, returnDate: "2026-12-08", status: "returned", note: "" }];
    const events = getHistoricalData(ctx, [], source).assets!;
    expect(events.map(e => e.event)).toEqual(["registered", "issue", "return", "damaged", "lost"]);
    expect(events.map(e => e.quantity)).toEqual([4, 3, 1, 1, 1]);
  });
  it("rejects mismatched active tenant and slug before any projection", () => {
    for (const source of [{ ...fixture(), tenantId: "foreign" }, { ...fixture(), tenantSlug: "foreign" }]) expect(withLiveHistory(EMPTY_HISTORY, ctx, source)).toEqual(EMPTY_HISTORY);
  });
  it("rejects explicitly foreign records inside a contaminated container", () => {
    const source = fixture();
    source.students.push({ ...source.students[0]!, id: "foreign", tenantId: "foreign" });
    source.leadershipAssignments.push({ ...source.leadershipAssignments[0]!, id: "foreign", tenant_id: "foreign" });
    source.assets.push({ ...source.assets[0]!, id: "foreign", tenant_id: "foreign" } as typeof source.assets[number]);
    const data = getHistoricalData(ctx, [], source);
    expect(data.students).toHaveLength(1); expect(data.leadership).toHaveLength(1); expect(data.assets).toHaveLength(1);
  });
  it("keeps student identity while restricting an asset head to authorized history", () => {
    const data = getHistoricalData({ ...ctx, role: "student", ownDepartments: ["assets"] }, [], fixture());
    expect(data.students).toEqual([]); expect(data.assets).toHaveLength(1); expect(data.leadership).toHaveLength(1);
    expect(getHistoricalData({ ...ctx, role: "student", ownDepartments: [] }, [], fixture()).assets).toEqual([]);
  });
});
