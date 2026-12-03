import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/services/api";
import { readStudentDocumentForUpload } from "@/features/membership/services/studentDocumentStorage";
import type { StudentDocument } from "@/features/membership/types/membership.types";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import type { Student, User } from "@/types/models";

vi.mock("@/features/membership/services/studentDocumentStorage", () => ({
  readStudentDocumentForUpload: vi.fn(),
}));

const tenantId = "school-doc-api";
const studentId = "student-doc-api";
const actor: User = {
  id: "membership-manager",
  username: "manager",
  fullName: "የአባልነት ኃላፊ",
  email: "",
  phone: "",
  role: "membership_head",
  active: true,
  failedLogins: 0,
  tenantId,
  schoolSlug: "doc-api",
  createdAt: "2025-01-01",
};
const student: Student = {
  id: studentId,
  code: "ST-API-1",
  tenantId,
  schoolSlug: "doc-api",
  fullName: "የሙከራ ተማሪ",
  christianName: "",
  gender: "M",
  birthDate: "2014-01-01",
  phone: "",
  address: "",
  guardianName: "",
  guardianPhone: "",
  guardianRelation: "",
  photoConsent: false,
  classId: "class-1",
  status: "active",
  joinDate: "2025-01-01",
  notes: "",
  enrollments: [],
};

beforeEach(() => {
  useAuth.getState().clear();
  useAuth.getState().setSession(actor.id, "token", "doc-api");
  useDb.setState({
    tenantId,
    tenantSlug: "doc-api",
    users: [actor],
    students: [student],
    studentDocuments: [],
  });
});

describe("membership document API adapter", () => {
  it("does not upload a file into a new school when the session changes during IndexedDB loading", async () => {
    let finish: ((file: Blob) => void) | undefined;
    vi.mocked(readStudentDocumentForUpload).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const document: StudentDocument = {
      id: 'race-document', tenant_id: tenantId, studentId, title: 'ማረጋገጫ', documentType: 'ማረጋገጫ', notes: '',
      fileName: 'document.pdf', mimeType: 'application/pdf', fileSize: 3,
      storageKey: `ssms-student-document:${tenantId}:race-document`, uploadedAt: '2026-01-01', uploadedBy: actor.id, status: 'active', syncStatus: 'pending',
    };
    const upload = api.membership.uploadDocument(document, 'original-document-key');
    useAuth.getState().setSession('other-user', 'other-token', 'another-school');
    if (!finish) throw new Error('File load did not start');
    finish(new Blob(['pdf'], { type: 'application/pdf' }));
    expect(await upload).toMatchObject({ ok: false, status: 403 });
    expect(useDb.getState().studentDocuments).toEqual([]);
  });
  it("uploads multipart file metadata and lists only the active tenant's documents", async () => {
    const id = "document-api-1";
    const file = new Blob(["pdf"], { type: "application/pdf" });
    vi.mocked(readStudentDocumentForUpload).mockResolvedValue(file);
    const document: StudentDocument = {
      id,
      tenant_id: tenantId,
      studentId,
      title: "የልደት ማረጋገጫ",
      documentType: "ማረጋገጫ",
      notes: "",
      fileName: "birth-certificate.pdf",
      mimeType: file.type,
      fileSize: file.size,
      storageKey: `ssms-student-document:${encodeURIComponent(tenantId)}:${encodeURIComponent(id)}`,
      uploadedAt: "2026-01-01T00:00:00.000Z",
      uploadedBy: actor.id,
      status: "active",
      syncStatus: "pending",
    };

    useDb.setState({
      studentDocuments: [{
        ...document,
        id: "foreign-document",
        tenant_id: "school-other",
        storageKey: "ssms-student-document:school-other:foreign-document",
      }],
    });
    const uploaded = await api.membership.uploadDocument(document, "idempotency-document-1");
    expect(uploaded).toMatchObject({ ok: true, data: { id, syncStatus: "synced" } });
    if (!uploaded.ok) return;
    const listed = await api.membership.documents(studentId);
    expect(listed).toMatchObject({ ok: true, data: [{ id, tenant_id: tenantId }] });
    if (listed.ok) expect(listed.data).toHaveLength(1);
    expect(useDb.getState().studentDocuments.find((row) => row.id === id)?.storageKey).toBe(document.storageKey);
    const archived = await api.membership.archiveDocument(uploaded.data, "idempotency-document-archive");
    expect(archived).toMatchObject({ ok: true });
    expect(useDb.getState().studentDocuments.find((row) => row.id === id)?.status).toBe("archived");
  });

  it("rejects a request routed through a different school slug", async () => {
    useAuth.getState().setSession(actor.id, "token", "another-school");
    const response = await api.membership.documents(studentId);
    expect(response).toMatchObject({ ok: false, status: 403 });
  });
});
