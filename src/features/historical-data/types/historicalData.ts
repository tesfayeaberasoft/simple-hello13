import type { AuditEntry, PeriodRecord } from "./part3";
/**
 * Historical Data contracts. Shapes mirror the planned Laravel `/api/v1/history/*`
 * responses (snake-free camelCase DTOs, ISO Gregorian dates, Ethiopian year keys)
 * so the mock source can be swapped for the API without UI rewrites.
 */
import type { Role } from "@/types/models";
import type { FinancialYear, FinanceHistoryRecord, FinanceCorrection, AttendanceHistoryRecord, AssetHistoryRecord, ArchiveDocument } from "./part2";

export type CalendarType = "ethiopian" | "gregorian";
export type HistoryTab = "dashboard" | "students" | "education" | "leadership" | "departments" | "finance" | "attendance" | "assets" | "documents" | "closing" | "audit" | "timeline" | "report";
/** Cross-category views (timeline, report) are visible to every history role and read only already-scoped rows. */
export type HistoryView = "timeline" | "report";
export type HistoryCategory = Exclude<HistoryTab, "dashboard" | HistoryView>;
export type DepartmentKey =
  | "membership" | "education" | "communication" | "secretary" | "finance"
  | "assets" | "mezmur" | "arts" | "development" | "custom";
export type StudentHistoryStatus = "active" | "inactive" | "transferred" | "graduated";

interface Scoped {
  id: string;
  tenantId: string;
  schoolSlug: string;
  /** True for demonstration data; the real API never sets it. */
  isSample: boolean;
}

/** Ethiopian academic year key, e.g. 2016 = 2016 ዓ.ም (Sep 2023 – Sep 2024). */
export type EthYear = number;

export interface AcademicYearRecord extends Scoped { year: EthYear; status: "closed" | "active"; startDate?: string; endDate?: string }

export interface StudentEnrollment { academicYear: EthYear; division: string; level: string; className: string; promoted: boolean }
export interface StatusChange { date: string; from: StudentHistoryStatus; to: StudentHistoryStatus; note: string }
export interface YearAttendance { academicYear: EthYear; present: number; total: number }

export interface StudentHistoryRecord extends Scoped {
  studentCode: string;
  fullName: string;
  registrationDate: string;
  status: StudentHistoryStatus;
  enrollments: StudentEnrollment[];
  statusChanges: StatusChange[];
  attendance: YearAttendance[];
  participation: string[];
}

export interface AssessmentSummary { name: string; date: string; average: number }
export interface TeacherChange { date: string; from: string; to: string }

export interface EducationHistoryRecord extends Scoped {
  academicYear: EthYear;
  division: string;
  level: string;
  className: string;
  teacher: string;
  subject: string;
  schedule: string;
  lessonsCovered: number;
  assessments: AssessmentSummary[];
  passRate: number;
  topStudent: string;
  promotedCount: number;
  enrolledCount: number;
  teacherChanges: TeacherChange[];
}

export interface LeadershipHistoryRecord extends Scoped {
  personName: string;
  position: string;
  department: DepartmentKey;
  startDate: string;
  endDate: string | null;
  responsibilities: string[];
  meetingsAttended: number;
  meetingsTotal: number;
  structureChange?: string;
}

export type DepartmentActivityType = "activity" | "program" | "meeting" | "report" | "responsibility";

export interface DepartmentHistoryRecord extends Scoped {
  department: DepartmentKey;
  academicYear: EthYear;
  type: DepartmentActivityType;
  title: string;
  date: string;
  participants: number;
  summary: string;
}

export interface TrendPoint extends Scoped {
  academicYear: EthYear;
  registrations: number;
  attendanceRate: number;
  income: number;
  expense: number;
  leadershipChanges: number;
  departmentActivities: number;
}

export interface HistoricalCounts { financialReports: number; archivedDocuments: number }

export interface HistoricalDataset {
  financialYears?: FinancialYear[];
  finance?: FinanceHistoryRecord[];
  corrections?: FinanceCorrection[];
  attendance?: AttendanceHistoryRecord[];
  assets?: AssetHistoryRecord[];
  documents?: ArchiveDocument[];
  periods?: PeriodRecord[];
  audit?: AuditEntry[];
  academicYears: AcademicYearRecord[];
  students: StudentHistoryRecord[];
  education: EducationHistoryRecord[];
  leadership: LeadershipHistoryRecord[];
  departments: DepartmentHistoryRecord[];
  trends: TrendPoint[];
  counts: HistoricalCounts;
  /** Aggregates require their own ownership; unscoped totals must never be shown. */
  countScope?: { tenantId: string; schoolSlug: string };
}

export interface HistoricalContext {
  tenantId: string;
  schoolSlug: string;
  role: Role | undefined;
  /** Departments a department head/leader may review; ignored for school-wide roles. */
  ownDepartments?: DepartmentKey[];
}

export interface HistoricalFilterState {
  calendar: CalendarType;
  academicYear?: EthYear;
  financialYear?: EthYear;
  from?: string;
  to?: string;
  department?: DepartmentKey;
  division?: string;
  level?: string;
  className?: string;
  member?: string;
  status?: string;
  query?: string;
  personType?: "student" | "teacher" | "member";
  category?: string;
  documentType?: string;
}

export interface HistoricalAccess {
  categories: HistoryCategory[];
  /** null = every department. */
  departments: DepartmentKey[] | null;
}
