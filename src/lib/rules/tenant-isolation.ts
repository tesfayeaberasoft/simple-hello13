/**
 * Tenant isolation rules for offline data. Pure functions so the future backend can mirror them:
 * every queued record carries tenant_id / school_slug / user_id / clientUuid / sync_status, and
 * each (tenant, user) pair gets its own IndexedDB key so one school's data never leaks into another.
 */
import type { ServerSyncStatus, SyncItem, SyncKind, SyncStatus } from "@/types/models";

export interface SyncScope {
  tenantId: string | null;
  schoolSlug: string | null;
  userId: string | null;
}

export const LEGACY_QUEUE_KEY = "ssms-sync-queue-v1";

export function queueKey(scope: SyncScope): string {
  return `ssms-sync-queue-v2:${scope.tenantId ?? "root"}:${scope.userId ?? "anon"}`;
}

/** Maps the UI status to the server-facing sync_status. */
export function toServerSyncStatus(status: SyncStatus): ServerSyncStatus {
  if (status === "synced") return "synced";
  if (status === "conflict") return "conflict";
  if (status === "error") return "failed";
  return "pending";
}

/** Financial kinds stay "pending server verification" until synced. */
export const FINANCIAL_KINDS: ReadonlySet<SyncKind> = new Set<SyncKind>(["finance_payment"]);

export function needsServerVerification(item: Pick<SyncItem, "kind" | "status">): boolean {
  return FINANCIAL_KINDS.has(item.kind) && item.status !== "synced";
}

/** Adds tenant/user metadata and derived flags to a queue item. */
export function stampItem<T extends Omit<SyncItem, "tenant_id" | "school_slug" | "user_id" | "sync_status" | "pending_verification">>(
  item: T,
  scope: SyncScope,
): SyncItem {
  return {
    ...item,
    tenant_id: scope.tenantId,
    school_slug: scope.schoolSlug,
    user_id: scope.userId,
    sync_status: toServerSyncStatus(item.status),
    pending_verification: needsServerVerification(item),
  };
}

/** Refreshes derived fields after a status change. */
export function withStatus(item: SyncItem, patch: Partial<SyncItem>): SyncItem {
  const next = { ...item, ...patch };
  return { ...next, sync_status: toServerSyncStatus(next.status), pending_verification: needsServerVerification(next) };
}

export function itemsForScope(items: SyncItem[], scope: SyncScope): SyncItem[] {
  return items.filter((i) => i.tenant_id === scope.tenantId && i.school_slug === scope.schoolSlug && i.user_id === scope.userId);
}

export function sameSyncScope(a: SyncScope, b: SyncScope): boolean {
  return a.tenantId === b.tenantId && a.schoolSlug === b.schoolSlug && a.userId === b.userId;
}

/** True when the URL moves to a different school than the one the session belongs to. */
export function isTenantSwitch(sessionSlug: string | null, nextSlug: string | null): boolean {
  return !!sessionSlug && !!nextSlug && sessionSlug !== nextSlug;
}
