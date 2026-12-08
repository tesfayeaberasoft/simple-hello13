import { useEffect, useMemo, useState } from "react";
import { useOnline } from "@/hooks/use-online";
import { useSyncQueue, unsyncedCount } from "@/lib/sync-queue";
import { currentScope } from "@/lib/sync-queue";
import { queueKey } from "@/lib/rules/tenant-isolation";
import { EMPTY_HISTORY, getHistoricalData } from "./historicalDataService";
import { historyCacheKey, readHistorySnapshot, saveHistorySnapshot, type HistoryCacheScope, type HistorySnapshot } from "./historyCache";
import type { HistoryMutation } from "../types/part2";
import type { LiveHistorySource } from "../rules/liveHistory";

/** Only a successful authorized online read is cached; offline reads never regenerate demo/live rows. */
export function useHistorySnapshot(scope: HistoryCacheScope, changes: HistoryMutation[], source: LiveHistorySource) {
  const online = useOnline();
  const queue = useSyncQueue();
  const key = historyCacheKey(scope);
  const [snapshot, setSnapshot] = useState<HistorySnapshot | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const departmentScope = (scope.ownDepartments ?? []).join("|");
  const data = useMemo(() => getHistoricalData(scope, changes, source), [scope.tenantId, scope.schoolSlug, scope.role, departmentScope, changes, source]);
  const pending = queue.scopeKey === queueKey(currentScope()) ? unsyncedCount(queue.items) : 0;
  const canRefresh = online && queue.loaded && !queue.syncing && queue.scopeKey === queueKey(currentScope()) && pending === 0;

  useEffect(() => { void useSyncQueue.getState().load(); }, [key]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    const read = async () => {
      try {
        const next = canRefresh ? await saveHistorySnapshot(scope, data) : await readHistorySnapshot(scope);
        if (active) { setSnapshot(next); setLoadedKey(key); }
      } catch { if (active) { setSnapshot(null); setLoadedKey(key); } }
    };
    void read();
    return () => { active = false; };
  }, [key, canRefresh, data]);

  const own = key && snapshot?.key === key ? snapshot : null;
  return { data: own?.data ?? EMPTY_HISTORY, downloadedAt: own?.downloadedAt ?? null, loading: !!key && loadedKey !== key, online, pending };
}