import type { StudentStatus } from "@/types/models";

export type MembershipEnrollmentStatus =
  | "active"
  | "inactive"
  | "archived"
  | "transferred"
  | "graduated"
  | "withdrawn";

export interface MembershipEnrollment {
  id: string;
  tenant_id: string;
  studentId: string;
  academicYearId: string;
  divisionId?: string;
  levelId?: string;
  classId: string;
  enrollmentDate: string;
  endDate?: string;
  status: MembershipEnrollmentStatus;
}
export interface MembershipEvent {
  id: string;
  tenant_id: string;
  studentId: string;
  type: "registered" | "archived" | "reactivated" | "status_changed";
  date: string;
  reason: string;
  approvedBy?: string;
  changedBy?: string;
  notes?: string;
  previousStatus?: StudentStatus;
  newStatus?: StudentStatus;
}

export type StudentDocumentStatus = "active" | "archived";
export type StudentDocumentSyncStatus = "pending" | "synced" | "conflict";

export interface StudentDocument {
  id: string;
  tenant_id: string;
  studentId: string;
  title: string;
  documentType: string;
  notes: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageKey: string;
  uploadedAt: string;
  uploadedBy: string;
  status: StudentDocumentStatus;
  syncStatus: StudentDocumentSyncStatus;
  serverDocumentId?: string;
}
