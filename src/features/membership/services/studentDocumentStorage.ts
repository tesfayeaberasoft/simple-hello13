import { get, set, createStore } from "idb-keyval";
import type { StudentDocument } from "@/features/membership/types/membership.types";
import { t } from "@/i18n";

const DB_NAME = "ssms-membership-documents";
const STORE_NAME = "files";
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
let documentStore: ReturnType<typeof createStore> | undefined;

function store() {
  return (documentStore ??= createStore(DB_NAME, STORE_NAME));
}

export function documentStorageKey(tenantId: string, documentId: string): string {
  return `ssms-student-document:${encodeURIComponent(tenantId)}:${encodeURIComponent(documentId)}`;
}

export async function saveStudentDocumentFile(
  tenantId: string,
  documentId: string,
  file: Pick<Blob, "type" | "size">,
): Promise<StudentDocument["storageKey"]> {
  if (!tenantId || !documentId) throw new Error(t.validation.required);
  if (!ALLOWED_MIME_TYPES.has(file.type)) throw new Error(t.membershipLeadership.documentErrors.invalidType);
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) throw new Error(t.membershipLeadership.documentErrors.invalidSize);
  const key = documentStorageKey(tenantId, documentId);
  await set(key, file, store());
  return key;
}

export async function readStudentDocumentFile(document: StudentDocument): Promise<Blob | undefined> {
  if (document.storageKey !== documentStorageKey(document.tenant_id, document.id)) return undefined;
  return get<Blob>(document.storageKey, store());
}

export async function readStudentDocumentForUpload(
  tenantId: string,
  document: StudentDocument,
): Promise<Blob> {
  if (document.tenant_id !== tenantId || document.storageKey !== documentStorageKey(tenantId, document.id)) {
    throw new Error(t.toast.noPermission);
  }
  const file = await readStudentDocumentFile(document);
  if (!file) throw new Error(t.membershipLeadership.documentErrors.fileMissing);
  return file;
}

export async function documentDownloadUrl(document: StudentDocument): Promise<string | null> {
  const file = await readStudentDocumentFile(document);
  return file ? URL.createObjectURL(file) : null;
}
