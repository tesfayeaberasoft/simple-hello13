import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { del, set } from "idb-keyval";
import { buildMockHistoricalData } from "@/features/historical-data/data/mockHistoricalData";
import { historyCacheKey, readHistorySnapshot, saveHistorySnapshot } from "@/features/historical-data/services/historyCache";
import { buildHistoryReportEvents } from "@/features/historical-data/rules/reportEvents";
import { scopeDataset } from "@/features/historical-data/rules/historicalRules";

const scope = { tenantId: "school-baja", schoolSlug: "baja", userId: "cache-manager", role: "manager" as const };
const raw = buildMockHistoricalData(scope.tenantId, scope.schoolSlug);

describe("Part 4 authorized offline history", () => {
  it("requires a previously downloaded snapshot rather than generating offline samples", async () => {
    const missing = { ...scope, userId: "never-downloaded" };
    const key = historyCacheKey(missing);
    if (key) await del(key);
    expect(await readHistorySnapshot(missing)).toBeNull();
  });

  it("persists a scoped download and reads it back with its actual read timestamp", async () => {
    const saved = await saveHistorySnapshot(scope, raw, "2026-12-07T14:00:00.000Z");
    expect(saved?.data.students.length).toBeGreaterThan(0);
    expect(await readHistorySnapshot(scope)).toEqual(saved);
  });

  it("never reuses another user, school, slug or broader role's cache", async () => {
    await saveHistorySnapshot(scope, raw);
    for (const other of [
      { ...scope, userId: "another-user" }, { ...scope, tenantId: "another-school" },
      { ...scope, schoolSlug: "another-slug" }, { ...scope, role: "mezmur_head" as const },
    ]) expect(await readHistorySnapshot(other)).toBeNull();
  });

  it("rechecks row authorization when reading a contaminated stored snapshot", async () => {
    const key = historyCacheKey(scope);
    if (!key) throw new Error("Missing cache key");
    const foreign = buildMockHistoricalData("foreign", "foreign");
    await set(key, { key, downloadedAt: "2026-12-07T14:00:00.000Z", data: { ...raw, students: [...raw.students, ...foreign.students] } });
    const restored = await readHistorySnapshot(scope);
    expect(restored?.data.students).toEqual(raw.students);
  });

  it("excludes student/finance records from a department head's stored download and export", async () => {
    const head = { ...scope, role: "mezmur_head" as const };
    await saveHistorySnapshot(head, raw);
    const restored = await readHistorySnapshot(head);
    expect(restored?.data.students).toEqual([]);
    expect(restored?.data.finance).toEqual([]);
    const events = restored ? buildHistoryReportEvents(restored.data) : [];
    expect(events.length).toBeGreaterThan(0);
    expect(events.some(row => row.kind === "finance" || row.kind === "registration")).toBe(false);
  });

  it("separates a student head's cache by assignment and re-scopes contaminated records", async () => {
    const assetHead = { ...scope, userId: "asset-student", role: "student" as const, ownDepartments: ["assets" as const] };
    const financeHead = { ...assetHead, ownDepartments: ["finance" as const] };
    expect(historyCacheKey(assetHead)).not.toBe(historyCacheKey(financeHead));
    await saveHistorySnapshot(assetHead, raw);
    const restored = await readHistorySnapshot(assetHead);
    expect(restored?.data.assets?.every(row => row.department === "assets")).toBe(true);
    expect(restored?.data.finance).toEqual([]);
    expect(await readHistorySnapshot({ ...assetHead, ownDepartments: [] })).toBeNull();
  });

  it("reports all authorized categories and excludes pending financial entries", () => {
    const scoped = scopeDataset(raw, scope);
    const posted = scoped.finance?.[0];
    if (!posted) throw new Error("Missing finance fixture");
    const pending = { ...posted, id: "pending-export-entry", status: "pending" as const };
    const events = buildHistoryReportEvents({ ...scoped, finance: [...(scoped.finance ?? []), pending] });
    for (const kind of ["education", "finance", "attendance", "asset", "document"]) expect(events.some(row => row.kind === kind)).toBe(true);
    expect(events.some(row => row.id === `${pending.id}:finance`)).toBe(false);
  });
});