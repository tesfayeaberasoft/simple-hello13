import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_HISTORY, historicalRawData } from "@/features/historical-data/services/historicalDataService";
import { advancePeriod, CLOSED_NOTICE_MS, financialEntryError, periodClosedAt, periodFor, periodId, periodMutationError, periodReportSnapshot, periodYearForDate, visibleFinancialPeriods, yearDefinitionId } from "@/features/historical-data/rules/part3Rules";
import type { HistoricalDataset } from "@/features/historical-data/types/historicalData";
import type { YearDefinition } from "@/features/historical-data/types/part3";
import type { HistoryMutation } from "@/features/historical-data/types/part2";
import { useDb } from "@/stores/db";
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";
import { useSyncQueue } from "@/lib/sync-queue";
import { t } from "@/i18n";

const ctx = { tenantId: "school-baja", schoolSlug: "baja", role: "manager" as const, userId: "budget-manager" };
const owned = { tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false };
const year = (value: number, from: string, to: string): YearDefinition => ({ ...owned, id: yearDefinitionId(ctx, "financial", value), kind: "financial", year: value, startDate: from, endDate: to });
const y2019 = year(2019, "2026-01-01", "2026-12-31");
const y2020 = year(2020, "2027-01-01", "2027-12-31");
const data: HistoricalDataset = { ...EMPTY_HISTORY, financialYears: [y2019, y2020].map(y => ({ ...y, status: "active" })) };
const at = "2026-12-09T07:00:00.000Z";
function closed() {
  const started = advancePeriod(periodFor(data, ctx, "financial", 2019), "initiated", ctx.userId, at);
  const reviewed = advancePeriod(started, "reviewed", ctx.userId, at, "", false, periodReportSnapshot(data, ctx, "financial", 2019));
  return { reviewed, record: advancePeriod(reviewed, "closed", ctx.userId, at) };
}

describe("budget-year lifecycle and notice eligibility", () => {
  it("keeps demonstration year labels from authorizing real entries until explicitly managed", () => {
    const sample: HistoricalDataset = { ...EMPTY_HISTORY, financialYears: [{ ...y2019, isSample: true, status: "closed" }] };
    expect(visibleFinancialPeriods(sample, ctx, Date.parse(at))).toHaveLength(0);
    expect(financialEntryError(sample, ctx, "2026-12-01")).toBe("unopened");
    const reopened = advancePeriod(closed().record, "reopened", ctx.userId, at, "approved correction", true);
    expect(visibleFinancialPeriods({ ...sample, periods: [reopened] }, ctx, Date.parse(at)).map(r => r.definition.year)).toEqual([2019]);
    expect(financialEntryError({ ...sample, periods: [reopened] }, ctx, "2026-12-01")).toBeNull();
  });
  it("shows 2020 and every other open year, but not another school's year", () => {
    const foreign = { ...y2020, year: 2021, tenantId: "other", schoolSlug: "other", status: "active" as const };
    expect(visibleFinancialPeriods({ ...data, financialYears: [...(data.financialYears ?? []), foreign] }, ctx, Date.parse(at)).map(r => [r.definition.year, r.period.status])).toEqual([[2020, "open"], [2019, "open"]]);
  });
  it("records and validates the closure timestamp against its immutable event", () => {
    const { reviewed, record } = closed();
    const d = { ...data, periods: [reviewed] };
    expect(record.closedAt).toBe(at);
    expect(periodMutationError(record, reviewed.revision, d, ctx)).toBeNull();
    expect(periodMutationError({ ...record, closedAt: "2026-12-10T00:00:00Z" }, reviewed.revision, d, ctx)).toBe("invalid");
  });
  it("expires precisely after 28 days without unlocking or deleting the year", () => {
    const d = { ...data, periods: [closed().record] };
    expect(CLOSED_NOTICE_MS).toBe(28 * 86400000);
    expect(visibleFinancialPeriods(d, ctx, Date.parse(at) + CLOSED_NOTICE_MS - 1).map(r => r.definition.year)).toEqual([2020, 2019]);
    expect(visibleFinancialPeriods(d, ctx, Date.parse(at) + CLOSED_NOTICE_MS).map(r => r.definition.year)).toEqual([2020]);
    expect(financialEntryError(d, ctx, "2026-12-01")).toBe("locked");
    expect(d.financialYears).toHaveLength(2);
  });
  it("clears the timer on reopen and sets a new timer on re-close", () => {
    const reopened = advancePeriod(closed().record, "reopened", ctx.userId, "2027-01-10T00:00:00Z", "approved correction", true);
    expect(reopened.closedAt).toBeUndefined();
    expect(periodClosedAt(reopened)).toBeUndefined();
    expect(financialEntryError({ ...data, periods: [reopened] }, ctx, "2026-12-01")).toBeNull();
    const started = advancePeriod(reopened, "initiated", ctx.userId, "2027-01-11T00:00:00Z");
    const reviewed = advancePeriod(started, "reviewed", ctx.userId, "2027-01-11T00:00:00Z", "", false, "[]");
    const reclosed = advancePeriod(reviewed, "closed", ctx.userId, "2027-01-12T00:00:00Z");
    expect(reclosed.closedAt).toBe("2027-01-12T00:00:00Z");
    expect(visibleFinancialPeriods({ ...data, periods: [reclosed] }, ctx, Date.parse(reclosed.closedAt ?? "")).map(r => r.definition.year)).toEqual([2020, 2019]);
  });
  it("uses legacy closing events, never restarts an undated old notice", () => {
    const { closedAt: _at, ...legacy } = closed().record;
    expect(periodClosedAt(legacy)).toBe(at);
    expect(visibleFinancialPeriods({ ...data, periods: [{ ...legacy, events: [] }] }, ctx, Date.parse(at)).map(r => r.definition.year)).toEqual([2020]);
  });
  it("requires explicit owned definitions including gaps and date boundaries", () => {
    expect(financialEntryError(data, ctx, "2027-01-01")).toBeNull();
    expect(financialEntryError(data, ctx, "2027-12-31")).toBeNull();
    expect(financialEntryError(data, ctx, "2028-01-01")).toBe("unopened");
    expect(financialEntryError(data, { ...ctx, tenantId: "other" }, "2027-01-01")).toBe("unopened");
    expect(financialEntryError(data, { ...ctx, schoolSlug: "other" }, "2027-01-01")).toBe("unopened");
    expect(financialEntryError(data, ctx, "2027-02-30")).toBe("unopened");
  });
});

describe("financial write boundaries", () => {
  beforeEach(() => {
    localStorage.clear();
    const school = useTenant.getState().getSchool("baja");
    if (!school) throw new Error("Missing school");
    useDb.getState().activateTenant(school);
    useDb.setState({ users: [{ id: ctx.userId, username: ctx.userId, fullName: "ሰብሳቢ", email: "", phone: "", role: "manager", active: true, tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, failedLogins: 0, createdAt: at }], historyMutations: [y2019, y2020].map(record => ({ kind: "year" as const, record })), transactions: [], devProjects: [], events: [] });
    useAuth.getState().setSession(ctx.userId, "test-session", ctx.schoolSlug);
    useSyncQueue.getState().reset();
  });
  afterEach(() => useAuth.getState().clear());
  const input = (date: string, type: "Income" | "Expense" = "Income") => ({ type, accountId: "a", categoryId: "c", amount: 100, date, description: "የበጀት ሙከራ", paymentMethod: "cash" as const });
  const project = { title: "ልማት", description: "", goal: "", budget: 100, startDate: "2028-01-01", endDate: "2028-02-01", status: "planned" as const, leadName: "ሰብሳቢ" };
  it.each(["Income", "Expense"] as const)("blocks unopened %s without creating transactions or years", type => {
    const before = historicalRawData(ctx, useDb.getState().historyMutations, useDb.getState()).financialYears?.map(y => y.id);
    expect(useDb.getState().addTransaction(input("2035-01-01", type))).toEqual({ ok: false, error: t.history.errors.unopened });
    expect(useDb.getState().transactions).toHaveLength(0);
    expect(historicalRawData(ctx, useDb.getState().historyMutations, useDb.getState()).financialYears?.map(y => y.id)).toEqual(before);
  });
  it("retains unmatched legacy transactions without generating a year", () => {
    const result = useDb.getState().addTransaction(input("2027-01-01"));
    if (!result.ok) throw new Error(result.error);
    useDb.setState({ transactions: [{ ...result.value, date: "2035-01-01" }] });
    const projected = historicalRawData(ctx, useDb.getState().historyMutations, useDb.getState());
    expect(projected.finance?.some(r => r.id === `live-${result.value.id}`)).toBe(true);
    expect(projected.financialYears?.some(y => y.year === 2027)).toBe(false);
  });
  it("records a selected 2020 monthly contribution while 2019 is closed and 2020 is open", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T12:00:00Z"));
    try {
      useDb.setState({
        contributions: [],
        historyMutations: [...useDb.getState().historyMutations, { kind: "period", record: closed().record, expectedRevision: 2 }],
      });
      const db = useDb.getState();
      const student = db.students[0];
      const account = db.accounts[0];
      if (!student || !account) throw new Error("Missing contribution fixtures");
      expect(useDb.getState().recordContribution({ studentId: student.id, period: "2020-01", amount: 100, accountId: account.id }).ok).toBe(true);
      const contribution = useDb.getState().contributions[0];
      const transaction = useDb.getState().transactions[0];
      expect(contribution).toMatchObject({ studentId: student.id, period: "2020-01", paidDate: "2027-09-12" });
      expect(transaction).toMatchObject({ type: "Income", date: "2027-09-12", contributorId: student.id });
      const projected = historicalRawData(ctx, useDb.getState().historyMutations, useDb.getState());
      expect(periodYearForDate(projected, ctx, "financial", transaction?.date ?? "")).toBe(2020);
    } finally {
      vi.useRealTimers();
    }
  });
  it("blocks closed income and expense even after the notice expires", () => {
    useDb.setState({ historyMutations: [...useDb.getState().historyMutations, { kind: "period", record: closed().record, expectedRevision: 2 }] });
    for (const type of ["Income", "Expense"] as const) expect(useDb.getState().addTransaction(input("2026-12-01", type))).toEqual({ ok: false, error: t.history.errors.locked });
    expect(useDb.getState().transactions).toHaveLength(0);
  });
  it("blocks unopened project/event budgets and old-to-new closed-year reassignment", () => {
    const db = useDb.getState();
    expect(db.addProject(project)).toEqual({ ok: false, error: t.history.errors.unopened });
    expect(db.addEvent({ ...project, type: "program", location: "ቤት" })).toEqual({ ok: false, error: t.history.errors.unopened });
    expect(db.addProject({ ...project, startDate: "2026-12-01" }).ok).toBe(true);
    expect(db.addEvent({ ...project, startDate: "2026-12-01", type: "program", location: "ቤት" }).ok).toBe(true);
    useDb.setState({ historyMutations: [...db.historyMutations, { kind: "period", record: closed().record, expectedRevision: 2 }] });
    const p = useDb.getState().devProjects[0]; const e = useDb.getState().events[0];
    if (!p || !e) throw new Error("Missing budget records");
    expect(useDb.getState().updateProject(p.id, { startDate: "2027-01-01" })).toEqual({ ok: false, error: t.history.errors.locked });
    expect(useDb.getState().updateEvent(e.id, { startDate: "2027-01-01" })).toEqual({ ok: false, error: t.history.errors.locked });
    expect(useDb.getState().devProjects[0]?.startDate).toBe("2026-12-01");
  });
  it("persists closedAt through rehydration", async () => {
    const mutation: HistoryMutation = { kind: "period", record: closed().record, expectedRevision: 2 };
    useDb.setState({ historyMutations: [...useDb.getState().historyMutations, mutation] });
    await useDb.persist.rehydrate();
    const record = useDb.getState().historyMutations.find(m => m.kind === "period" && m.record.id === periodId(ctx.tenantId, ctx.schoolSlug, "financial", 2019));
    expect(record?.kind === "period" ? record.record.closedAt : undefined).toBe(at);
  });
  it("rejects queued payments when the year closes before replay", async () => {
    const item = await useSyncQueue.getState().enqueue({ kind: "finance_payment", data: { amount: 100, description: "ክፍያ", date: "2026-12-01" } }, "ክፍያ");
    useDb.setState({ historyMutations: [...useDb.getState().historyMutations, { kind: "period", record: closed().record, expectedRevision: 2 }] });
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 0, failed: 1 });
    expect(useSyncQueue.getState().items.find(i => i.clientUuid === item.clientUuid)?.sync_status).not.toBe("synced");
  });
  it("denies a stale school session and absent tenant scope", () => {
    useAuth.getState().setSession(ctx.userId, "test", "other");
    expect(useDb.getState().addTransaction(input("2027-01-01")).ok).toBe(false);
    useDb.setState({ tenantId: null });
    expect(useDb.getState().addTransaction(input("2027-01-01")).ok).toBe(false);
    expect(useDb.getState().transactions).toHaveLength(0);
  });
});
