import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";
import { useSyncQueue } from "@/lib/sync-queue";
import { submitOrQueue } from "@/lib/sync-queue";
import { useUi } from "@/stores/ui";
import { useDb } from "@/stores/db";
import { documentStorageKey } from "@/features/membership/services/studentDocumentStorage";
import type { StudentDocument } from "@/features/membership/types/membership.types";
import type { Student, User } from "@/types/models";
import { resetTenantSession } from "@/lib/session-isolation";
import {
  isTenantSwitch,
  itemsForScope,
  needsServerVerification,
  queueKey,
  stampItem,
  toServerSyncStatus,
} from "@/lib/rules/tenant-isolation";

const base = { clientUuid: "c1", kind: "task_update" as const, label: "x", payload: {}, createdAt: "2026-01-01T00:00:00", status: "pending" as const };

beforeEach(() => {
  useSyncQueue.getState().reset();
  useAuth.getState().clear();
  useUi.setState({ simulateOffline: false });
});

afterEach(() => vi.restoreAllMocks());

describe("tenant-aware queue metadata", () => {
  it("stamps tenant_id, school_slug, user_id and sync_status", () => {
    const item = stampItem(base, { tenantId: "school-bontu", schoolSlug: "bontu", userId: "u1" });
    expect(item).toMatchObject({ tenant_id: "school-bontu", school_slug: "bontu", user_id: "u1", sync_status: "pending", clientUuid: "c1" });
  });

  it("maps UI statuses to pending | synced | conflict | failed", () => {
    expect(toServerSyncStatus("syncing")).toBe("pending");
    expect(toServerSyncStatus("error")).toBe("failed");
    expect(toServerSyncStatus("conflict")).toBe("conflict");
    expect(toServerSyncStatus("synced")).toBe("synced");
  });

  it("keeps financial records pending server verification until synced", () => {
    expect(needsServerVerification({ kind: "finance_payment", status: "pending" })).toBe(true);
    expect(needsServerVerification({ kind: "finance_payment", status: "synced" })).toBe(false);
    expect(needsServerVerification({ kind: "attendance", status: "pending" })).toBe(false);
  });

  it("uses a separate storage key per school and user", () => {
    const a = queueKey({ tenantId: "school-bontu", schoolSlug: "bontu", userId: "u1" });
    expect(a).not.toBe(queueKey({ tenantId: "school-woliso", schoolSlug: "woliso", userId: "u1" }));
    expect(a).not.toBe(queueKey({ tenantId: "school-bontu", schoolSlug: "bontu", userId: "u2" }));
  });

  it("enqueue records the active school and user", async () => {
    useAuth.getState().setSession("u1", "tok", "bontu");
    const item = await useSyncQueue.getState().enqueue({ kind: "task_update", data: { id: "t1", status: "done" } as never }, "x");
    expect(item).toMatchObject({ tenant_id: "school-bontu", school_slug: "bontu", user_id: "u1", sync_status: "pending" });
    expect(item.clientUuid).toBeTruthy();
  });

  it("queues a write offline with tenant metadata and preserves a server conflict on replay", async () => {
    useAuth.getState().setSession("u1", "tok", "bontu");
    const school = useTenant.getState().getSchool('bontu');
    if (!school) throw new Error('Missing test school');
    useDb.getState().activateTenant(school);
    useDb.setState({ users: [{ id: 'u1', username: 'manager', fullName: 'ሰብሳቢ', email: '', phone: '', role: 'school_manager', active: true, failedLogins: 0, createdAt: '2026-01-01', tenantId: school.id, schoolSlug: school.slug }], tasks: [{ id: 'task-1', title: 'ተግባር', description: '', assigneeName: 'ሰብሳቢ', assigneeUserId: 'u1', dueDate: '2026-12-20', status: 'Pending', priority: 'normal', createdAt: '2026-01-01', tenant_id: school.id, schoolSlug: school.slug }] });
    useUi.setState({ simulateOffline: true });
    const queued = await submitOrQueue({ kind: "task_update", data: { id: "task-1", status: "Completed" } }, "task");
    expect(queued).toMatchObject({ ok: true, queued: true });
    const item = useSyncQueue.getState().items[0];
    expect(item).toMatchObject({ tenant_id: "school-bontu", school_slug: "bontu", user_id: "u1", status: "pending" });

    useUi.setState({ simulateOffline: false });
    vi.spyOn(api.tasks, "updateStatus").mockResolvedValue({ ok: false, error: "conflict", status: 409, conflict: true });
    await useSyncQueue.getState().syncNow();
    expect(useSyncQueue.getState().items[0]).toMatchObject({ clientUuid: item?.clientUuid, status: "conflict", sync_status: "conflict" });
  });

  it("queues tenant-owned document uploads and marks their metadata conflicted on replay", async () => {
    useAuth.getState().setSession("u1", "tok", "bontu");
    const document: StudentDocument = {
      id: "document-1",
      tenant_id: "school-bontu",
      studentId: "student-1",
      title: "የልደት ማረጋገጫ",
      documentType: "ማረጋገጫ",
      notes: "",
      fileName: "document.pdf",
      mimeType: "application/pdf",
      fileSize: 10,
      storageKey: documentStorageKey("school-bontu", "document-1"),
      uploadedAt: "2026-01-01T00:00:00.000Z",
      uploadedBy: "u1",
      status: "active",
      syncStatus: "pending",
    };
    const actor: User = {
      id: "u1", username: "manager", fullName: "ሰብሳቢ", email: "", phone: "",
      role: "membership_head", active: true, failedLogins: 0, tenantId: "school-bontu",
      schoolSlug: "bontu", createdAt: "2025-01-01",
    };
    const student: Student = {
      id: "student-1", code: "ST-001", tenantId: "school-bontu", schoolSlug: "bontu",
      fullName: "ተማሪ አንድ", christianName: "", gender: "M", birthDate: "2014-01-01",
      phone: "", address: "", guardianName: "", guardianPhone: "", guardianRelation: "",
      photoConsent: false, classId: "class-1", status: "active", joinDate: "2025-01-01",
      notes: "", enrollments: [],
    };
    useDb.setState({
      tenantId: "school-bontu",
      tenantSlug: "bontu",
      users: [actor],
      students: [student],
      studentDocuments: [],
    });
    useUi.setState({ simulateOffline: true });
    const outcome = await submitOrQueue({ kind: "membership_document_upload", data: document }, "document");
    expect(outcome).toMatchObject({ ok: true, queued: true });
    const queued = useSyncQueue.getState().items[0];
    expect(queued).toMatchObject({
      tenant_id: "school-bontu",
      school_slug: "bontu",
      user_id: "u1",
      payload: { kind: "membership_document_upload", data: { tenant_id: "school-bontu" } },
    });

    useUi.setState({ simulateOffline: false });
    vi.spyOn(api.membership, "uploadDocument").mockResolvedValue({ ok: false, error: "conflict", status: 409, conflict: true });
    await useSyncQueue.getState().syncNow();
    expect(useSyncQueue.getState().items[0]).toMatchObject({ status: "conflict", sync_status: "conflict" });
    expect(useDb.getState().studentDocuments[0]).toMatchObject({ tenant_id: "school-bontu", syncStatus: "conflict" });
  });
});

describe("logout and school switch isolation", () => {
  it("filters out rows from another school", () => {
    const mine = stampItem(base, { tenantId: "school-bontu", schoolSlug: "bontu", userId: "u1" });
    const other = stampItem({ ...base, clientUuid: "c2" }, { tenantId: "school-woliso", schoolSlug: "woliso", userId: "u1" });
    expect(itemsForScope([mine, other], { tenantId: "school-bontu", schoolSlug: "bontu", userId: "u1" })).toEqual([mine]);
  });

  it("detects a switch only between two different schools", () => {
    expect(isTenantSwitch("bontu", "woliso")).toBe(true);
    expect(isTenantSwitch("bontu", "bontu")).toBe(false);
    expect(isTenantSwitch(null, "woliso")).toBe(false);
  });

  it("sign-out clears session and the in-memory queue", async () => {
    useAuth.getState().setSession("u1", "tok", "bontu");
    useTenant.getState().setActiveSlug("bontu");
    await useSyncQueue.getState().enqueue({ kind: "task_update", data: { id: "t1", status: "done" } as never }, "x");
    resetTenantSession();
    expect(useSyncQueue.getState().items).toHaveLength(0);
    expect(useAuth.getState()).toMatchObject({ userId: null, token: null, tenantSlug: null });
    expect(useTenant.getState().activeSlug).toBeNull();
  });

  it("a new school's queue never contains the previous school's items", async () => {
    useAuth.getState().setSession("u1", "tok", "bontu");
    await useSyncQueue.getState().enqueue({ kind: "task_update", data: { id: "t1", status: "done" } as never }, "a");
    useAuth.getState().setSession("u2", "tok2", "woliso");
    const item = await useSyncQueue.getState().enqueue({ kind: "task_update", data: { id: "t2", status: "done" } as never }, "b");
    const items = useSyncQueue.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0]?.clientUuid).toBe(item.clientUuid);
    expect(items[0]?.tenant_id).toBe("school-woliso");
  });
});
