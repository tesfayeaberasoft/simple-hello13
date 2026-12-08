import { describe, expect, it } from "vitest";
import { buildMockHistoricalData } from "@/features/historical-data/data/mockHistoricalData";
import { getHistoricalData, historicalRawData } from "@/features/historical-data/services/historicalDataService";
import { archiveFileKey, archiveVisible, attendanceStats, filterAssets, filterAttendance, filterDocuments, filterFinance, financeTotals, historyMutationError } from "@/features/historical-data/rules/part2Rules";
import type { ArchiveDocument, FinanceCorrection, HistoryWriteContext } from "@/features/historical-data/types/part2";
import { ethToIso } from "@/lib/ethiopian-calendar";
import { scopeDataset } from "@/features/historical-data/rules/historicalRules";

const ctx: HistoryWriteContext = { tenantId: "school-baja", schoolSlug: "baja", role: "finance", userId: "u-finance" };
const raw = buildMockHistoricalData(ctx.tenantId, ctx.schoolSlug);
const posted = raw.finance?.find(r => r.status === "posted" && r.type === "income");
if (!posted) throw new Error("Missing posted finance fixture");
const original = posted;
const correction = (): FinanceCorrection => ({ id: "correction-test", tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false, originalId: original.id, kind: "reversal", amount: original.amount, effect: -1, reason: "የተደገመ መዝገብ", date: "2026-12-07", authorId: ctx.userId, status: "pending" });
const secretary: HistoryWriteContext = { ...ctx, role: "secretary", userId: "secretary-test" };
const document = (): ArchiveDocument => ({ id: "archive-test", tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false, title: "ቃለ ጉባኤ", date: "2023-09-11", type: "minutes", department: "secretary", confidential: true, status: "active", versions: [{ number: 1, date: "2026-12-07", authorId: secretary.userId, note: "መጀመሪያ", body: "የመጀመሪያው ይዘት", fileKey: "", fileName: "" }] });

describe("historical finance protection", () => {
  it("saves only a pending correction without changing posted rows or totals", () => {
    const before = structuredClone(raw.finance);
    const record = correction();
    expect(historyMutationError({ kind: "correction", record }, raw, ctx)).toBeNull();
    const after = historicalRawData(ctx, [{ kind: "correction", record }]);
    expect(after.finance).toEqual(before);
    expect(financeTotals(after.finance ?? [])).toEqual(financeTotals(raw.finance ?? []));
    expect(after.corrections?.find(r => r.id === record.id)?.status).toBe("pending");
  });
  it.each(["manager", "school_manager", "secretary", "student", "teacher"] as const)("denies %s correction writes", role => {
    expect(historyMutationError({ kind: "correction", record: correction() }, raw, { ...ctx, role })).toBe("denied");
  });
  it("rejects altered reversal amounts and duplicate requests", () => {
    const record = correction();
    expect(historyMutationError({ kind: "correction", record: { ...record, amount: record.amount + 1 } }, raw, ctx)).toBe("invalid");
    expect(historyMutationError({ kind: "correction", record: { ...record, id: "another" } }, { ...raw, corrections: [record] }, ctx)).toBe("conflict");
  });
  it.each([{ tenantId: "other" }, { schoolSlug: "other" }])("denies a mismatched correction scope %j", mismatch => {
    expect(historyMutationError({ kind: "correction", record: { ...correction(), ...mismatch } }, raw, ctx)).toBe("denied");
  });
});

describe("archive versions and permissions", () => {
  it("appends a version, preserving every earlier version", () => {
    const old = document();
    const record = { ...old, versions: [...old.versions, { ...old.versions[0], number: 2, date: "2026-12-07", authorId: secretary.userId, body: "አዲስ ይዘት", note: "ማሻሻያ", fileKey: "", fileName: "" }] };
    expect(historyMutationError({ kind: "document", record, expectedVersion: 1 }, { ...raw, documents: [old] }, secretary)).toBeNull();
    expect(historyMutationError({ kind: "document", record: { ...record, versions: record.versions.map(v => v.number === 1 ? { ...v, body: "tampered" } : v) }, expectedVersion: 1 }, { ...raw, documents: [old] }, secretary)).toBe("invalid");
    expect(historyMutationError({ kind: "document", record, expectedVersion: 0 }, { ...raw, documents: [old] }, secretary)).toBe("conflict");
  });
  it("archives without deleting versions and prevents edits to archived documents", () => {
    const old = document();
    const record = { ...old, status: "archived" as const, archivedBy: secretary.userId, archivedAt: "2026-12-07" };
    expect(historyMutationError({ kind: "document", record, expectedVersion: 1 }, { ...raw, documents: [old] }, secretary)).toBeNull();
    expect(historyMutationError({ kind: "document", record: old, expectedVersion: 1 }, { ...raw, documents: [record] }, secretary)).toBe("conflict");
  });
  it("denies secretary access to finance documents and cross-school files", () => {
    const financeDoc = { ...document(), department: "finance" as const };
    expect(archiveVisible(financeDoc, secretary)).toBe(false);
    expect(historyMutationError({ kind: "document", record: financeDoc, expectedVersion: 0 }, raw, secretary)).toBe("denied");
    expect(archiveVisible({ ...document(), schoolSlug: "other" }, secretary)).toBe(false);
    expect(archiveVisible({ ...document(), tenantId: "other" }, secretary)).toBe(false);
    expect(archiveFileKey(ctx.tenantId, ctx.schoolSlug, "id", 1)).not.toBe(archiveFileKey(ctx.tenantId, "other", "id", 1));
  });
  it("rejects cross-school attachment references", () => {
    const record = document();
    record.versions = record.versions.map(v => ({ ...v, fileKey: archiveFileKey("other", "other", record.id, 1) }));
    expect(historyMutationError({ kind: "document", record, expectedVersion: 0 }, raw, secretary)).toBe("invalid");
  });
  it("filters every Part 2 source by both tenant fields before exposing data", () => {
    for (const mismatch of [{ tenantId: "other" }, { schoolSlug: "other" }]) {
      const scoped = scopeDataset({ ...raw, documents: [document()] }, { ...ctx, ...mismatch, role: "school_manager" });
      for (const key of ["finance", "attendance", "assets", "documents", "corrections"] as const) expect(scoped[key] ?? []).toEqual([]);
    }
    expect(getHistoricalData(secretary).finance).toEqual([]);
    expect(getHistoricalData({ ...ctx, role: "student" }).documents).toEqual([]);
  });
});

describe("Part 2 canonical calendar filters", () => {
  it("preserves leap Pagume document filters when switching calendars", () => {
    const from = ethToIso({ year: 2015, month: 13, day: 6 });
    expect(from).toBe("2023-09-11");
    expect(filterDocuments([document()], { calendar: "ethiopian", from, to: from })).toHaveLength(1);
    expect(filterDocuments([document()], { calendar: "gregorian", from, to: from })).toHaveLength(1);
    expect(filterDocuments([document()], { calendar: "ethiopian", from: "2023-09-12" })).toHaveLength(0);
  });
  it("keeps finance, attendance and asset date results identical across calendars", () => {
    const range = { from: "2023-09-12", to: "2026-09-10" };
    for (const calendar of ["ethiopian", "gregorian"] as const) {
      const other = calendar === "ethiopian" ? "gregorian" : "ethiopian";
      expect(filterFinance(raw.finance ?? [], { ...range, calendar })).toEqual(filterFinance(raw.finance ?? [], { ...range, calendar: other }));
      expect(filterAttendance(raw.attendance ?? [], { ...range, calendar })).toEqual(filterAttendance(raw.attendance ?? [], { ...range, calendar: other }));
      expect(filterAssets(raw.assets ?? [], { ...range, calendar })).toEqual(filterAssets(raw.assets ?? [], { ...range, calendar: other }));
    }
    expect((raw.attendance ?? []).length).toBeGreaterThan(0);
    expect(attendanceStats(raw.attendance ?? []).total).toBe(raw.attendance?.length);
  });
});