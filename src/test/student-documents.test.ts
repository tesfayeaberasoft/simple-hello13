import "fake-indexeddb/auto";
import { File as NodeFile } from "node:buffer";
import { describe, expect, it } from "vitest";
import {
  documentStorageKey,
  readStudentDocumentFile,
  readStudentDocumentForUpload,
  saveStudentDocumentFile,
} from "@/features/membership/services/studentDocumentStorage";
import type { StudentDocument } from "@/features/membership/types/membership.types";

const makeDocument = (tenantId: string, id: string, storageKey = documentStorageKey(tenantId, id)): StudentDocument => ({
  id,
  tenant_id: tenantId,
  studentId: "student-1",
  title: "የልደት ማረጋገጫ",
  documentType: "ማረጋገጫ",
  notes: "",
  fileName: "document.pdf",
  mimeType: "application/pdf",
  fileSize: 3,
  storageKey,
  uploadedAt: "2026-01-01T00:00:00.000Z",
  uploadedBy: "user-1",
  status: "active",
  syncStatus: "pending",
});

describe("tenant-scoped student document storage", () => {
  it("stores and reads the attached file using a tenant-owned key", async () => {
    const tenantId = `school-${crypto.randomUUID()}`;
    const id = crypto.randomUUID();
    const file = new NodeFile(["pdf"], "document.pdf", { type: "application/pdf" });
    const key = await saveStudentDocumentFile(tenantId, id, file);
    const result = await readStudentDocumentForUpload(tenantId, makeDocument(tenantId, id, key));

    expect(key).toBe(documentStorageKey(tenantId, id));
    expect(result).toMatchObject({ size: 3, type: "application/pdf" });
  });

  it("does not allow reading a document through a different tenant scope", async () => {
    const owner = `school-${crypto.randomUUID()}`;
    const otherTenant = `school-${crypto.randomUUID()}`;
    const id = crypto.randomUUID();
    const file = new NodeFile(["pdf"], "document.pdf", { type: "application/pdf" });
    await saveStudentDocumentFile(owner, id, file);

    await expect(readStudentDocumentForUpload(otherTenant, makeDocument(owner, id))).rejects.toThrow();
    expect(await readStudentDocumentFile(makeDocument(otherTenant, id))).toBeUndefined();
  });

  it("rejects unsupported attachments before storing them", async () => {
    const file = new NodeFile(["text"], "note.txt", { type: "text/plain" });
    await expect(saveStudentDocumentFile("school-a", crypto.randomUUID(), file)).rejects.toThrow();
  });
});
