import { beforeEach, describe, expect, it } from "vitest";
import {
  REPORT_KINDS,
  buildReport,
  defaultReportFilter,
  normalizeReportDate,
  type ReportDepartment,
  type ReportFilter,
  type ReportKind,
  type ReportPeriod,
} from "@/lib/rules/reports";
import { DEFAULT_TENANT_ID, DEFAULT_TENANT_SLUG } from "@/lib/rules/tenant-data";
import { BAJA_SCHOOL, migrateTenantState, useTenant } from "@/stores/tenant";
import { seedData, useDb } from "@/stores/db";
import { useAuth } from "@/stores/auth";
import { usePlatform } from "@/stores/platform";
import { tenantDbKey } from "@/lib/rules/tenant-data";
import { t } from "@/i18n";

const scope = { tenantId: DEFAULT_TENANT_ID, slug: DEFAULT_TENANT_SLUG };
const GENERATED = "2026-11-29T12:00:00.000Z";

function bajaManager() {
  const user = useDb.getState().users.find((u) => u.role === "manager" && u.active);
  if (!user) throw new Error("Expected active seeded Baja manager");
  return user;
}

function runReport(patch: Partial<ReportFilter> = {}) {
  const db = useDb.getState();
  const filter: ReportFilter = {
    department: "membership",
    kind: "students",
    period: "annual",
    year: 2026,
    segment: 1,
    classId: "",
    levelId: "",
    status: "",
    calendar: "gregorian",
    ...patch,
  };
  return buildReport(db, bajaManager(), scope, filter, GENERATED);
}

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  usePlatform.setState({ adminToken: null, managers: [] });
  useTenant.setState({ schools: migrateTenantState({}, 0).schools, activeSlug: null });
  useDb.getState().activateTenant(null);
  useDb.getState().activateTenant(BAJA_SCHOOL);
});

describe("Fresh Baja workspace report seeding & filter matching", () => {
  it("initializes usable 2026 records across every report department and category", () => {
    const db = useDb.getState();
    expect(db.tenantId).toBe(DEFAULT_TENANT_ID);
    expect(db.tenantSlug).toBe(DEFAULT_TENANT_SLUG);

    for (const [department, kinds] of Object.entries(REPORT_KINDS) as Array<[ReportDepartment, ReportKind[]]>) {
      for (const kind of kinds) {
        const annual = runReport({ department, kind, period: "annual", year: 2026, segment: 1 });
        expect(annual, `${department}/${kind} should produce a report`).not.toBeNull();
        expect(annual!.rows.length, `${department}/${kind} should have seeded 2026 rows`).toBeGreaterThan(0);

        const defaultFilter = defaultReportFilter(db, department, kind, "2026-11-29", "gregorian");
        expect(defaultFilter.year).toBe(2026);
        const fromDefault = buildReport(db, bajaManager(), scope, defaultFilter, GENERATED);
        expect(fromDefault?.rows.length ?? 0, `${department}/${kind} default filter should not be empty`).toBeGreaterThan(0);

        const ethFilter = defaultReportFilter(db, department, kind, "2026-11-29", "ethiopian");
        const fromEth = buildReport(db, bajaManager(), scope, ethFilter, GENERATED);
        expect(fromEth?.rows.length ?? 0, `${department}/${kind} Ethiopian calendar filter should not be empty`).toBeGreaterThan(0);
      }
    }
  });

  it.each([
    { period: "monthly" as ReportPeriod, segment: 9, label: t.reports.periods.monthly, department: "membership" as ReportDepartment, kind: "students" as ReportKind },
    { period: "quarterly" as ReportPeriod, segment: 3, label: t.reports.periods.quarterly, department: "membership" as ReportDepartment, kind: "students" as ReportKind },
    { period: "semiannual" as ReportPeriod, segment: 2, label: t.reports.periods.semiannual, department: "membership" as ReportDepartment, kind: "students" as ReportKind },
    { period: "annual" as ReportPeriod, segment: 1, label: t.reports.periods.annual, department: "membership" as ReportDepartment, kind: "students" as ReportKind },
    { period: "monthly" as ReportPeriod, segment: 11, label: t.reports.periods.monthly, department: "finance" as ReportDepartment, kind: "transactions" as ReportKind },
    { period: "quarterly" as ReportPeriod, segment: 4, label: t.reports.periods.quarterly, department: "finance" as ReportDepartment, kind: "transactions" as ReportKind },
    { period: "semiannual" as ReportPeriod, segment: 2, label: t.reports.periods.semiannual, department: "finance" as ReportDepartment, kind: "transactions" as ReportKind },
    { period: "annual" as ReportPeriod, segment: 1, label: t.reports.periods.annual, department: "finance" as ReportDepartment, kind: "transactions" as ReportKind },
    { period: "monthly" as ReportPeriod, segment: 11, label: t.reports.periods.monthly, department: "education" as ReportDepartment, kind: "scores" as ReportKind },
    { period: "quarterly" as ReportPeriod, segment: 4, label: t.reports.periods.quarterly, department: "education" as ReportDepartment, kind: "teacherAttendance" as ReportKind },
  ])("matches $period ($label) segment $segment in 2026 for $department/$kind", ({ period, segment, label, department, kind }) => {
    const report = runReport({ department, kind, period, year: 2026, segment });
    expect(report).not.toBeNull();
    expect(report!.period).toBe(label);
    expect(report!.rows.length).toBeGreaterThan(0);
    expect(report!.summary[0]?.value).toBe(report!.rows.length);
  });

  it("normalizes Gregorian ISO timestamps and unpadded dates without timezone drift", () => {
    expect(normalizeReportDate("2026-11-22T09:00:00Z")).toBe("2026-11-22");
    expect(normalizeReportDate(" 2026-9-5 ")).toBe("2026-09-05");
    expect(normalizeReportDate("2026-02-30")).toBeNull();
  });

  it("filters by class, optional sub-level, and status without falsely returning empty results", () => {
    const firstClass = useDb.getState().classes[0]!;
    const byClass = runReport({ department: "membership", kind: "students", classId: firstClass.id });
    expect(byClass!.rows.length).toBeGreaterThan(0);

    const activeOnly = runReport({ department: "membership", kind: "students", classId: firstClass.id, status: "active" });
    expect(activeOnly!.rows.length).toBeGreaterThan(0);

    const verifiedTx = runReport({ department: "finance", kind: "transactions", status: "Verified" });
    const pendingTx = runReport({ department: "finance", kind: "transactions", status: "Pending" });
    expect(verifiedTx!.rows.length).toBeGreaterThan(0);
    expect(pendingTx!.rows.length).toBeGreaterThan(0);
    expect(verifiedTx!.rows.length + pendingTx!.rows.length).toBeLessThanOrEqual(
      runReport({ department: "finance", kind: "transactions" })!.rows.length,
    );

    // Add optional sub-levels to the first class and assign one 2026 student to sublevel-a
    const targetStudent = useDb.getState().students.find((s) => s.classId === firstClass.id && s.joinDate.startsWith("2026-"));
    expect(targetStudent).toBeDefined();
    useDb.setState((s) => ({
      classes: s.classes.map((c) =>
        c.id === firstClass.id
          ? { ...c, sublevels: [{ id: "sub-a", name: "ደረጃ ሀ" }, { id: "sub-b", name: "ደረጃ ለ" }] }
          : c,
      ),
      students: s.students.map((st) => (st.id === targetStudent!.id ? { ...st, level_id: "sub-a" } : st)),
    }));

    const bySublevel = runReport({ department: "membership", kind: "students", classId: firstClass.id, levelId: "sub-a", status: "active" });
    expect(bySublevel).not.toBeNull();
    expect(bySublevel!.rows.length).toBe(1);
    expect(bySublevel!.rows[0]?.[0]).toBe(targetStudent!.code);

    // Reject a sub-level that does not belong to the chosen class
    expect(runReport({ department: "membership", kind: "students", classId: firstClass.id, levelId: "missing-sub" })).toBeNull();
  });

  it("restores missing report demo sources on Baja without overwriting existing edits and skips non-demo schools", () => {
    const manager = bajaManager();
    useAuth.getState().setSession(manager.id, "tok", DEFAULT_TENANT_SLUG);

    // Clear transactions & membership attendance while keeping a custom student name intact
    const keptStudentId = useDb.getState().students[0]!.id;
    useDb.setState((s) => ({
      students: s.students.map((st) => (st.id === keptStudentId ? { ...st, fullName: "የተስተካከለ ተማሪ" } : st)),
      transactions: [],
      attendanceSessions: s.attendanceSessions.filter((a) => a.source !== "membership"),
    }));
    expect(runReport({ department: "finance", kind: "transactions" })!.rows.length).toBe(0);

    expect(useDb.getState().restoreReportDemo()).toBe(true);
    expect(runReport({ department: "finance", kind: "transactions" })!.rows.length).toBeGreaterThan(0);
    expect(runReport({ department: "membership", kind: "membershipAttendance" })!.rows.length).toBeGreaterThan(0);
    expect(useDb.getState().students.find((st) => st.id === keptStudentId)?.fullName).toBe("የተስተካከለ ተማሪ");

    // Non-demo school must refuse demo sample restoration
    const other = useTenant.getState().getSchool("woliso");
    expect(other).toBeDefined();
    useDb.getState().activateTenant(other!);
    expect(useDb.getState().restoreReportDemo()).toBe(false);
    expect(useDb.getState().transactions.length).toBe(0);
  });

  it("backfills missing tenantId on legacy persisted Baja manager so reports and demo restore succeed without noAccess", () => {
    // Simulate an older v8 saved Baja workspace where seeded users lacked tenantId and transactions were empty
    const legacy = seedData();
    legacy.transactions = [];
    expect(legacy.users.find((u) => u.id === "u-manager")?.tenantId).toBeUndefined();

    useDb.getState().activateTenant(null);
    localStorage.setItem(tenantDbKey(DEFAULT_TENANT_SLUG), JSON.stringify({ state: legacy, version: 8 }));
    useDb.getState().activateTenant(BAJA_SCHOOL);

    const upgradedManager = useDb.getState().users.find((u) => u.id === "u-manager");
    expect(upgradedManager?.tenantId).toBe(DEFAULT_TENANT_ID);

    useAuth.getState().setSession("u-manager", "tok", DEFAULT_TENANT_SLUG);
    expect(runReport({ department: "membership", kind: "students" })!.rows.length).toBeGreaterThan(0);
    expect(runReport({ department: "finance", kind: "transactions" })!.rows.length).toBe(0);
    expect(useDb.getState().restoreReportDemo()).toBe(true);
    expect(runReport({ department: "finance", kind: "transactions" })!.rows.length).toBeGreaterThan(0);

    // A platform-assigned manager for Baja can also restore, while another school's manager is rejected
    const bajaMgr = usePlatform.getState().assignManager(BAJA_SCHOOL.id, { fullName: "ባጃ ኃላፊ", username: "baja.mgr", phone: "+251911000111" });
    useAuth.getState().setSession(bajaMgr.id, "tok", DEFAULT_TENANT_SLUG);
    expect(useDb.getState().restoreReportDemo()).toBe(true);

    const wolisoMgr = usePlatform.getState().assignManager("school-woliso", { fullName: "ወልዕሶ ኃላፊ", username: "woliso.mgr", phone: "+251911000222" });
    useAuth.getState().setSession(wolisoMgr.id, "tok", DEFAULT_TENANT_SLUG);
    expect(useDb.getState().restoreReportDemo()).toBe(false);
  });
});