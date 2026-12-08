import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EMPTY_HISTORY } from "@/features/historical-data/services/historicalDataService";
import { datePeriodLocked, periodId, periodYearForDate } from "@/features/historical-data/rules/part3Rules";
import type { PeriodRecord, YearDefinition } from "@/features/historical-data/types/part3";
import type { HistoryMutation } from "@/features/historical-data/types/part2";
import { emptyRecord } from "@/lib/rules/phase3";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { useTenant } from "@/stores/tenant";
import { t } from "@/i18n";
import type { User } from "@/types/models";

const scope = { tenantId: "school-baja", schoolSlug: "baja", role: "manager" as const };
const owned = { tenantId: scope.tenantId, schoolSlug: scope.schoolSlug, isSample: false };
const academic: YearDefinition = { ...owned, id: "academic-2019", kind: "academic", year: 2019, startDate: "2026-09-11", endDate: "2027-09-10" };
const financial: YearDefinition = { ...owned, id: "financial-2020", kind: "financial", year: 2020, startDate: "2026-01-01", endDate: "2026-12-31" };
const closedFinancial: PeriodRecord = { ...owned, id: periodId(scope.tenantId, scope.schoolSlug, "financial", financial.year), kind: "financial", year: financial.year, status: "closed", revision: 3, events: [] };
const data = {
  ...EMPTY_HISTORY,
  academicYears: [{ ...academic, status: "active" as const }],
  financialYears: [{ ...financial, status: "active" as const }],
  periods: [closedFinancial],
};
const manager: User = { id: "period-manager", username: "period-manager", fullName: "ሰብሳቢ", email: "", phone: "", role: "manager", active: true, tenantId: scope.tenantId, schoolSlug: scope.schoolSlug, failedLogins: 0, createdAt: "2026-01-01" };

function storePeriodMutations(academicStatus: PeriodRecord["status"] = "open"): HistoryMutation[] {
  const academicPeriod: PeriodRecord = { ...owned, id: periodId(scope.tenantId, scope.schoolSlug, "academic", academic.year), kind: "academic", year: academic.year, status: academicStatus, revision: academicStatus === "open" ? 0 : 3, events: [] };
  return [{ kind: "year", record: academic }, { kind: "year", record: financial }, { kind: "period", record: closedFinancial, expectedRevision: 2 }, { kind: "period", record: academicPeriod, expectedRevision: Math.max(0, academicPeriod.revision - 1) }];
}

describe("department academic and budget-year alignment", () => {
  it("uses independently defined academic and financial ranges for the same date", () => {
    expect(periodYearForDate(data, scope, "academic", "2026-12-01")).toBe(2019);
    expect(periodYearForDate(data, scope, "financial", "2026-12-01")).toBe(2020);
    expect(periodYearForDate(data, { ...scope, tenantId: "school-other", schoolSlug: "other" }, "financial", "2026-12-01")).toBe(2019);
  });

  it("locks only the explicitly closed budget year and unlocks it after reopening", () => {
    expect(datePeriodLocked(data, scope, "financial", "2026-12-01")).toBe(true);
    expect(datePeriodLocked(data, scope, "academic", "2026-12-01")).toBe(false);
    expect(datePeriodLocked({ ...data, periods: [{ ...closedFinancial, status: "reopened" }] }, scope, "financial", "2026-12-01")).toBe(false);
  });
});

describe("closed-year operational writes", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuth.getState().clear();
    const school = useTenant.getState().getSchool(scope.schoolSlug);
    if (!school) throw new Error("Missing Baja fixture");
    useDb.getState().activateTenant(school);
    useDb.setState({ users: [manager], historyMutations: storePeriodMutations(), phase3Records: [] });
    useAuth.getState().setSession(manager.id, "period-test", scope.schoolSlug);
  });
  afterEach(() => useAuth.getState().clear());

  it("rejects finance and dated asset entries in a closed budget year", () => {
    const db = useDb.getState();
    const account = db.accounts[0];
    const category = db.financeCategories.find(row => row.kind === "income");
    const assetCategory = db.assetCategories[0];
    const asset = db.assets[0];
    if (!account || !category || !assetCategory || !asset) throw new Error("Missing finance/asset fixtures");
    const transactionCount = db.transactions.length;
    const assetCount = db.assets.length;
    const maintenanceCount = db.assetMaintenance.length;

    expect(db.addTransaction({ type: "Income", accountId: account.id, categoryId: category.id, amount: 100, date: "2026-12-01", description: "የተዘጋ ዓመት", paymentMethod: "cash" })).toEqual({ ok: false, error: t.history.errors.locked });
    expect(db.addAsset({ name: "ማይክ", categoryId: assetCategory.id, totalQuantity: 1, damagedQuantity: 0, condition: "new", location: "መክደኛ", unitValue: 1000, acquiredDate: "2026-12-01", notes: "" })).toEqual({ ok: false, error: t.history.errors.locked });
    expect(db.addMaintenance({ assetId: asset.id, quantity: 1, description: "ጥገና", cost: 100, date: "2026-12-01", vendor: "አበበ" })).toEqual({ ok: false, error: t.history.errors.locked });
    expect(useDb.getState().transactions).toHaveLength(transactionCount);
    expect(useDb.getState().assets).toHaveLength(assetCount);
    expect(useDb.getState().assetMaintenance).toHaveLength(maintenanceCount);
  });

  it("rejects department records dated inside a closed academic year", () => {
    useDb.setState({ historyMutations: storePeriodMutations("closed") });
    const record = { ...emptyRecord("message", scope.tenantId, "closed-period-message"), title: "የዓመቱ መልዕክት", body: "መልዕክት", date: "2026-12-01" };
    expect(useDb.getState().savePhase3(record)).toEqual({ ok: false, error: t.history.errors.locked });
    expect(useDb.getState().phase3Records).toEqual([]);
  });
});
