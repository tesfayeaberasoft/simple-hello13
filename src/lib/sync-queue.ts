import type { HistoryMutation } from "@/features/historical-data/types/part2";
import type { TeacherInput } from "@/lib/rules/teacher-registration";
import type { TaskInput } from '@/lib/rules/tasks';
import type { Assessment, LessonSchedule, SchoolClass } from "@/types/models";
import type { ScorePublication } from '@/lib/rules/score-publication';
import type { Phase3Mutation } from "@/types/phase3";
/**
 * Offline sync queue persisted in IndexedDB. Each record carries a device-generated `clientUuid`
 * so the server never inserts it twice. When online, writes go straight to the API; when offline
 * they are queued and pushed on reconnect or when the user presses "sync now".
 */
import { create } from "zustand";
import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { api, usingMockApi, type ApiResult, type AssetIssueInput, type AttendanceInput, type AttendanceCorrectionInput, type FinancePaymentInput } from "@/services/api";
import { useDb } from "@/stores/db";
import { isOnlineNow } from "@/hooks/use-online";
import { uuid } from "@/lib/format";
import type { Announcement, OrganizationChange, SyncItem, SyncKind, TaskStatus } from "@/types/models";
import type { ReturnInput } from "@/lib/rules/assets";
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";
import { DEFAULT_TENANT_SLUG } from "@/lib/rules/tenant-data";
import { LEGACY_QUEUE_KEY, itemsForScope, queueKey, stampItem, withStatus, type SyncScope } from "@/lib/rules/tenant-isolation";
import { sameSyncScope } from "@/lib/rules/tenant-isolation";
import { t } from "@/i18n";
import type { LeadershipAssignment, LeadershipPolicy, LeadershipPosition } from "@/features/leadership/types/leadership.types";
import type { LeadershipAccountStatusInput, LeadershipPasswordResetInput, LeadershipProfileUpdateInput, MemberExitInput, MemberReactivationInput } from "@/services/api";
import type { StudentDocument } from "@/features/membership/types/membership.types";

/** Current (tenant, user) scope from the session; root/legacy routes use tenant null. */
export function currentScope(): SyncScope {
  const { userId, tenantSlug } = useAuth.getState();
  const school = tenantSlug ? useTenant.getState().getSchool(tenantSlug) : undefined;
  return { tenantId: school?.id ?? null, schoolSlug: school ? tenantSlug : null, userId };
}

export type SyncPayload =
  | { kind: "history_save"; data: HistoryMutation }
  | { kind: "teacher_save"; data: TeacherInput }
  | { kind: 'score_publish'; data: ScorePublication }
  | { kind: "attendance"; data: AttendanceInput }
  | { kind: "attendance_correct"; data: AttendanceCorrectionInput }
  | { kind: "organization_save"; data: OrganizationChange }
  | { kind: "task_update"; data: { id: string; status: TaskStatus } }
  | { kind: "task_create"; data: TaskInput }
  | { kind: "asset_issue"; data: AssetIssueInput }
  | { kind: "asset_return"; data: { issueId: string; input: ReturnInput } }
  | { kind: "finance_payment"; data: FinancePaymentInput }
  | { kind: "phase3_save"; data: Phase3Mutation }
  | { kind: "phase3_read"; data: { id: string } }
  | { kind: "announcement_save"; data: { announcement: Announcement } }
  | { kind: "class_save"; data: SchoolClass }
  | { kind: "assessment_save"; data: Omit<Assessment, "id" | "tenant_id"> }
  | { kind: "schedule_save"; data: Omit<LessonSchedule, "id" | "tenant_id"> & { id?: string } }
  | { kind: "schedule_remove"; data: { id: string } }
  | { kind: "member_archive"; data: MemberExitInput }
  | { kind: "member_reactivate"; data: MemberReactivationInput }
  | { kind: "membership_document_upload"; data: StudentDocument }
  | { kind: "membership_document_archive"; data: StudentDocument }
  | { kind: "leadership_assign"; data: Omit<LeadershipAssignment, "tenant_id" | "status"> }
  | { kind: "leadership_transfer"; data: { assignmentId: string; assignment: Omit<LeadershipAssignment, "tenant_id" | "status" | "startDate" | "endDate" | "reason" | "transferredToId"> & { transferDate: string } } }
  | { kind: "leadership_end"; data: { assignmentId: string; input: { endDate: string; status: "completed" | "removed"; reason: string; approvedBy?: string; notes?: string } } }
  | { kind: "leadership_policy_save"; data: Omit<LeadershipPolicy, "tenant_id"> }
  | { kind: "leadership_position_save"; data: Omit<LeadershipPosition, "tenant_id"> }
  | { kind: "leadership_account_status"; data: LeadershipAccountStatusInput }
  | { kind: "leadership_profile_update"; data: LeadershipProfileUpdateInput }
  | { kind: "leadership_password_reset"; data: LeadershipPasswordResetInput };

function send(p: SyncPayload, clientUuid: string): Promise<ApiResult<unknown>> {
  switch (p.kind) {
    case "history_save": return api.history.save(p.data, clientUuid);
    case "teacher_save": return api.teachers.save(p.data, clientUuid);
    case 'score_publish': return api.publications.publish(p.data, clientUuid);
    case "organization_save": return api.organization.save(p.data, clientUuid);
    case "attendance_correct": return api.attendance.correct(p.data, clientUuid);
    case "phase3_save": return api.phase3.save(p.data,clientUuid);
    case "class_save": return api.classes.save(p.data, clientUuid);
    case "assessment_save": return api.assessments.save(p.data, clientUuid);
    case "schedule_save": return api.schedules.save(p.data, clientUuid);
    case "schedule_remove": return api.schedules.remove(p.data.id, clientUuid);
    case "phase3_read": return api.phase3.read(p.data.id,clientUuid);
    case "announcement_save": return api.announcements.save(p.data.announcement, clientUuid);
    case "attendance":
      return api.attendance.submit({ ...p.data, clientUuid });
    case "task_update":
      return api.tasks.updateStatus(p.data.id, p.data.status, clientUuid);
    case 'task_create': return api.tasks.create(p.data, clientUuid);
    case "asset_issue":
      return api.assets.issue(p.data, clientUuid);
    case "asset_return":
      return api.assets.return(p.data.issueId, p.data.input, clientUuid);
    case "finance_payment":
      return api.finance.recordPayment(p.data, clientUuid);
    case "member_archive": return api.membership.exit(p.data, clientUuid);
    case "member_reactivate": return api.membership.reactivate(p.data, clientUuid);
    case "membership_document_upload": return api.membership.uploadDocument(p.data, clientUuid);
    case "membership_document_archive": return api.membership.archiveDocument(p.data, clientUuid);
    case "leadership_assign": return api.leadership.assign(p.data, clientUuid);
    case "leadership_transfer": return api.leadership.transfer(p.data.assignmentId, p.data.assignment, clientUuid);
    case "leadership_end": return api.leadership.end(p.data.assignmentId, p.data.input, clientUuid);
    case "leadership_policy_save": return api.leadership.savePolicy(p.data, clientUuid);
    case "leadership_position_save": return api.leadership.savePosition(p.data, clientUuid);
    case "leadership_account_status": return api.leadership.setAccountStatus(p.data, clientUuid);
    case "leadership_profile_update": return api.leadership.updateLeaderProfile(p.data, clientUuid);
    case "leadership_password_reset": return api.leadership.resetStudentPassword(p.data, clientUuid);
  }
}

function applyMembershipMutation(payload: SyncPayload) {
  const db = useDb.getState();
  switch (payload.kind) {
    case "member_archive": return db.archiveStudentMember(payload.data);
    case "member_reactivate": return db.reactivateStudentMember(payload.data);
    case "membership_document_upload": return db.saveStudentDocument(payload.data);
    case "membership_document_archive": return db.archiveStudentDocument(payload.data.id);
    case "leadership_assign": return db.assignStudentLeader(payload.data);
    case "leadership_transfer": return db.transferStudentLeader(payload.data.assignmentId, payload.data.assignment);
    case "leadership_end": return db.endStudentLeadership(payload.data.assignmentId, payload.data.input);
    case "leadership_policy_save": return db.saveLeadershipPolicy(payload.data);
    case "leadership_position_save": return db.saveLeadershipPosition(payload.data);
    case "leadership_account_status": return db.setLeaderAccountActive(payload.data.studentId, payload.data.active, payload.data.reason);
    case "leadership_profile_update": return db.updateLeaderProfile(payload.data.studentId, payload.data);
    case "leadership_password_reset": return db.resetLeaderPassword(payload.data.studentId, payload.data.temporaryPassword);
    default: return null;
  }
}

interface SyncState {
  items: SyncItem[];
  loaded: boolean;
  syncing: boolean;
  /** IndexedDB key of the scope currently in memory. */
  scopeKey: string | null;
  load: () => Promise<void>;
  /** Drops in-memory items (unsynced data stays in its own scope's IndexedDB slot). */
  reset: () => void;
  enqueue: (payload: SyncPayload, label: string, clientUuid?: string) => Promise<SyncItem>;
  syncNow: () => Promise<{ synced: number; failed: number }>;
  retry: (clientUuid: string) => Promise<void>;
  discard: (clientUuid: string) => void;
  clearSynced: () => void;
}

/** Last successful sync per tenant/user queue key, so the timestamp never crosses schools. */
export const lastSyncKey = (scopeKey: string) => `${scopeKey}:last-sync`;
export function recordLastSync(scopeKey: string | null, at = new Date().toISOString()) {
  if (!scopeKey || typeof localStorage === "undefined") return;
  try { localStorage.setItem(lastSyncKey(scopeKey), at); } catch { /* storage full: timestamp is advisory */ }
}
export function readLastSync(scopeKey: string | null): string | null {
  if (!scopeKey || typeof localStorage === "undefined") return null;
  try { return localStorage.getItem(lastSyncKey(scopeKey)); } catch { return null; }
}

function persistItems(key: string | null, items: SyncItem[]) {
  if (!key || typeof indexedDB === "undefined") return;
  void idbSet(key, items).catch(() => undefined);
}

export const useSyncQueue = create<SyncState>()((set, get) => {
  let generation = 0;
  const update = (clientUuid: string, patch: Partial<SyncItem>) => {
    const items = get().items.map((i) => (i.clientUuid === clientUuid ? withStatus(i, patch) : i));
    set({ items });
    persistItems(get().scopeKey, items);
  };

  const pushOne = async (item: SyncItem) => {
    const scope = currentScope();
    const run = generation;
    const stillCurrent = () => run === generation && sameSyncScope(scope, currentScope()) && get().scopeKey === queueKey(scope);
    if (!stillCurrent() || itemsForScope([item], scope).length !== 1) return false;
    update(item.clientUuid, { status: "syncing" });
    let res: ApiResult<unknown>;
    try {
      res = await send(item.payload as SyncPayload, item.clientUuid);
    } catch {
      res = { ok: false, status: 0, error: t.workspace.failed };
    }
    // The old scope retains an interrupted row for reload; never update the new school's store.
    if (!stillCurrent()) return false;
    if (res.ok) {
      update(item.clientUuid, { status: "synced" });
      recordLastSync(get().scopeKey);
      const payload = item.payload as SyncPayload;
      if (payload.kind === "membership_document_upload") {
        useDb.getState().setStudentDocumentSyncStatus(payload.data.id, "synced");
      } else if (payload.kind === "membership_document_archive") {
        useDb.getState().setStudentDocumentSyncStatus(payload.data.id, "synced");
      }
      return true;
    }
    const patch: Partial<SyncItem> = { status: res.conflict ? "conflict" : "error", error: res.error };
    update(item.clientUuid, patch);
    const payload = item.payload as SyncPayload;
    if (res.conflict && payload.kind === "membership_document_upload") {
      useDb.getState().setStudentDocumentSyncStatus(payload.data.id, "conflict");
    }
    return false;
  };

  return {
    items: [],
    loaded: false,
    syncing: false,
    scopeKey: null,
    load: async () => {
      const scope = currentScope();
      const key = queueKey(scope);
      if (get().loaded && get().scopeKey === key) return;
      generation++;
      set({ items: [], loaded: false, scopeKey: key });
      if (typeof indexedDB === "undefined") {
        set({ loaded: true });
        return;
      }
      let stored = (await idbGet<SyncItem[]>(key).catch(() => undefined)) ?? [];
      // One-time adoption of the pre-tenant queue belongs strictly to Baja/legacy scope, never other schools.
      if (scope.schoolSlug === null || scope.schoolSlug === DEFAULT_TENANT_SLUG) {
        const legacy = await idbGet<SyncItem[]>(LEGACY_QUEUE_KEY).catch(() => undefined);
        if (legacy?.length) {
          stored = [...stored, ...legacy.map((i) => stampItem(i, scope))];
          void idbDel(LEGACY_QUEUE_KEY).catch(() => undefined);
        }
      }
      if (get().scopeKey !== key) return; // scope changed while loading
      // Anything interrupted mid-sync goes back to pending; foreign-scope rows are never shown.
      const items = itemsForScope(stored, scope).map((i) => (i.status === "syncing" ? withStatus(i, { status: "pending" }) : i));
      set({ items, loaded: true });
      persistItems(key, items);
    },
    reset: () => { generation++; set({ items: [], loaded: false, syncing: false, scopeKey: null }); },
    enqueue: async (payload, label, clientUuid) => {
      const requestedScope = currentScope();
      await get().load();
      const scope = currentScope();
      if (!sameSyncScope(requestedScope, scope)) throw new Error(t.toast.noPermission);
      const key = queueKey(scope);
      // Never append into another tenant's/user's queue.
      if (get().scopeKey !== key) set({ items: [], scopeKey: key, loaded: false });
      const item = stampItem(
        {
          clientUuid: clientUuid ?? uuid(),
          kind: payload.kind as SyncKind,
          label,
          payload,
          createdAt: new Date().toISOString().slice(0, 19),
          status: "pending",
        },
        scope,
      );
      const items = [item, ...get().items];
      set({ items });
      if (typeof indexedDB !== "undefined") await idbSet(key,items);
      return item;
    },
    syncNow: async () => {
      if (get().syncing || !isOnlineNow()) return { synced: 0, failed: 0 };
      if (!get().loaded && get().items.length === 0) await get().load();
      const scope = currentScope();
      const run = generation;
      if (get().scopeKey !== queueKey(scope)) return { synced: 0, failed: 0 };
      set({ syncing: true });
      let synced = 0;
      let failed = 0;
      const pending = get().items.filter((i) => i.status === "pending" || i.status === "error").reverse();
      for (const item of pending) {
        if (run !== generation || !sameSyncScope(scope, currentScope())) break;
        if (await pushOne(item)) synced++;
        else failed++;
      }
      if (run === generation) set({ syncing: false });
      return { synced, failed };
    },
    retry: async (clientUuid) => {
      const item = get().items.find((i) => i.clientUuid === clientUuid);
      if (item && isOnlineNow()) await pushOne(item);
    },
    discard: (clientUuid) => {
      const items = get().items.filter((i) => i.clientUuid !== clientUuid);
      set({ items });
      persistItems(get().scopeKey, items);
    },
    clearSynced: () => {
      const items = get().items.filter((i) => i.status !== "synced");
      set({ items });
      persistItems(get().scopeKey, items);
    },
  };
});

export function unsyncedCount(items: SyncItem[]): number {
  return items.filter((i) => i.status !== "synced").length;
}

export type SubmitOutcome = { ok: true; queued: boolean } | { ok: false; error: string; conflict: boolean };

/** Sends an offline-capable write now, or queues it in IndexedDB when the device is offline. */
export async function submitOrQueue(payload: SyncPayload, label: string): Promise<SubmitOutcome> {
  const scope = currentScope();
  const clientUuid = uuid();
  const queueLocally = async (): Promise<SubmitOutcome> => {
    if (!sameSyncScope(scope, currentScope())) return { ok: false, error: t.toast.noPermission, conflict: false };
    let item: SyncItem;
    try {
      item = await useSyncQueue.getState().enqueue(payload, label, clientUuid);
    } catch {
      return { ok: false, error: t.workspace.failed, conflict: false };
    }
    if (!sameSyncScope(scope, currentScope())) return { ok: false, error: t.toast.noPermission, conflict: false };
    // The mock adapter reads the on-device store, so pending attendance and organization
    // writes must also read back there. Replays use the same IDs/clientUuid.
    if (usingMockApi()) {
      const db = useDb.getState();
      const result = payload.kind === "attendance" ? db.submitAttendance({ ...payload.data, clientUuid: item.clientUuid })
        : payload.kind === "history_save" ? db.saveHistoryMutation(payload.data)
        : payload.kind === "organization_save" ? db.applyOrganizationChange(payload.data)
        : payload.kind === "teacher_save" ? db.saveTeacher({ ...payload.data, clientUuid: item.clientUuid })
        : payload.kind === 'task_create' ? db.addTask({ ...payload.data, clientUuid: item.clientUuid })
        : payload.kind === 'task_update' ? db.updateTaskStatus(payload.data.id, payload.data.status)
        : payload.kind === "class_save" ? db.saveClass(payload.data)
        : payload.kind === "assessment_save" ? db.saveAssessment(payload.data)
        : payload.kind === 'score_publish' ? db.publishScores(payload.data)
        : payload.kind === "schedule_save" ? db.saveSchedule(payload.data)
        : payload.kind === "schedule_remove" ? db.removeSchedule(payload.data.id)
        : payload.kind === "attendance_correct" ? db.correctAttendance(payload.data.id, payload.data.records, payload.data.reason)
        : payload.kind === "announcement_save" ? db.saveAnnouncement(payload.data.announcement) : null;
      if (result && !result.ok) {
        useSyncQueue.getState().discard(item.clientUuid);
        return { ok: false, error: result.error, conflict: false };
      }
    }
    const membershipResult = applyMembershipMutation(payload);
    if (membershipResult && !membershipResult.ok) {
      useSyncQueue.getState().discard(item.clientUuid);
      return { ok: false, error: membershipResult.error, conflict: false };
    }
    return { ok: true, queued: true };
  };
  if (!isOnlineNow()) {
    return queueLocally();
  }
  let res: ApiResult<unknown>;
  try {
    res = await send(payload, clientUuid);
  } catch {
    res = { ok: false, status: 0, error: t.workspace.failed };
  }
  if (!sameSyncScope(scope, currentScope())) return { ok: false, error: t.toast.noPermission, conflict: false };
  if (res.ok) {
    if (payload.kind === "announcement_save") {
      const saved = useDb.getState().saveAnnouncement(payload.data.announcement);
      if (!saved.ok) return { ok: false, error: saved.error, conflict: false };
    }
    if (!usingMockApi()) {
      const local = applyMembershipMutation(payload);
      if (local && !local.ok) return { ok: false, error: local.error, conflict: false };
    }
    if (payload.kind === "membership_document_upload" || payload.kind === "membership_document_archive") {
      useDb.getState().setStudentDocumentSyncStatus(payload.data.id, "synced");
    }
    recordLastSync(queueKey(scope));
    return { ok: true, queued: false };
  }
  if (res.status === 0) {
    // Network failed mid-request: keep it safe in the queue.
    return queueLocally();
  }
  if (res.conflict && payload.kind === "membership_document_upload") {
    const saved = useDb.getState().saveStudentDocument({ ...payload.data, syncStatus: "conflict" });
    if (!saved.ok) return { ok: false, error: saved.error, conflict: true };
    useDb.getState().setStudentDocumentSyncStatus(payload.data.id, "conflict");
  } else if (res.conflict && payload.kind === "membership_document_archive") {
    useDb.getState().setStudentDocumentSyncStatus(payload.data.id, "conflict");
  }
  return { ok: false, error: res.error, conflict: !!res.conflict };
}
