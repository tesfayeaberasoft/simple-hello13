import { get, set } from "idb-keyval";
import { scopeDataset } from "../rules/historicalRules";
import type { HistoricalContext, HistoricalDataset } from "../types/historicalData";

export interface HistoryCacheScope extends HistoricalContext { userId: string }
export interface HistorySnapshot { key: string; downloadedAt: string; data: HistoricalDataset }

/** Role is part of the key: a demotion cannot reuse a broader, previously downloaded snapshot. */
export function historyCacheKey(scope: HistoryCacheScope): string | null {
  if (!scope.tenantId || !scope.schoolSlug || !scope.userId || !scope.role) return null;
  return `ssms-history-v1:${JSON.stringify([scope.tenantId, scope.schoolSlug, scope.userId, scope.role, [...(scope.ownDepartments ?? [])].sort()])}`;
}

export async function saveHistorySnapshot(scope: HistoryCacheScope, data: HistoricalDataset, downloadedAt = new Date().toISOString()): Promise<HistorySnapshot | null> {
  const key = historyCacheKey(scope);
  if (!key) return null;
  const snapshot = { key, downloadedAt, data: scopeDataset(data, scope) };
  await set(key, snapshot);
  return snapshot;
}

export async function readHistorySnapshot(scope: HistoryCacheScope): Promise<HistorySnapshot | null> {
  const key = historyCacheKey(scope);
  if (!key) return null;
  const snapshot = await get<HistorySnapshot>(key);
  if (!snapshot || snapshot.key !== key || !Number.isFinite(Date.parse(snapshot.downloadedAt))) return null;
  return { ...snapshot, data: scopeDataset(snapshot.data, scope) };
}

export function historyRecordCount(data: HistoricalDataset): number {
  return data.students.length + data.education.length + data.leadership.length + data.departments.length
    + (data.finance?.length ?? 0) + (data.attendance?.length ?? 0) + (data.assets?.length ?? 0) + (data.documents?.length ?? 0);
}