import type { PeriodRecord, YearDefinition } from "./part3";
import type { DepartmentKey, HistoricalContext } from "./historicalData";

export interface HistoryOwned { id: string; tenantId: string; schoolSlug: string; isSample: boolean }
export interface FinancialYear extends HistoryOwned { year: number; startDate: string; endDate: string; status: "closed" | "active" }
export interface FinanceHistoryRecord extends HistoryOwned {
  financialYear: number; date: string; type: "income" | "expense"; category: string; amount: number;
  reference: string; description: string; status: "posted" | "pending"; approvedBy: string; approvedAt: string; supportingReference: string;
}
export interface FinanceCorrection extends HistoryOwned {
  originalId: string; kind: "reversal" | "adjustment"; amount: number; effect: 1 | -1; reason: string;
  date: string; authorId: string; status: "pending";
}
export interface AttendanceHistoryRecord extends HistoryOwned {
  academicYear: number; date: string; personId: string; personName: string; personType: "student" | "teacher" | "member";
  division: string; level: string; className: string; department: DepartmentKey;
  status: "present" | "absent" | "late" | "excused"; memberStatus: "active" | "inactive";
}
export type AssetEvent = "registered" | "purchase" | "assignment" | "issue" | "return" | "damaged" | "lost" | "condition" | "transfer" | "disposal";
export interface AssetHistoryRecord extends HistoryOwned {
  assetId: string; assetName: string; category: string; date: string; event: AssetEvent; quantity: number;
  department: DepartmentKey; holder: string; condition: "good" | "damaged" | "lost" | "disposed"; from: string; to: string; note: string; reference: string;
}
export interface ArchiveVersion { number: number; date: string; authorId: string; note: string; body: string; fileKey: string; fileName: string }
export interface ArchiveDocument extends HistoryOwned {
  /** Live Secretary projections are read-only here; their operational editor owns revisions/files. */
  sourceRecordId?: string;
  title: string; date: string; type: "minutes" | "letter" | "report" | "other"; department: DepartmentKey;
  confidential: boolean; status: "active" | "archived"; versions: ArchiveVersion[]; archivedBy?: string; archivedAt?: string;
}
export type HistoryMutation =
  | { kind: "year"; record: YearDefinition }
  | { kind: "correction"; record: FinanceCorrection }
  | { kind: "document"; record: ArchiveDocument; expectedVersion: number }
  | { kind: "period"; record: PeriodRecord; expectedRevision: number };
export interface HistoryWriteContext extends HistoricalContext { userId: string }
