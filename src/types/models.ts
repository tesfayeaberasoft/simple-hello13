export type OrganizationalRole =
  | "system_admin" | "school_manager" | "membership_head" | "education_head"
  | "communication_head" | "secretary" | "finance_head" | "asset_head"
  | "mezmur_head" | "arts_head" | "development_head" | "teacher" | "student";

/** Legacy IDs remain valid so saved accounts and credentials do not change. */
export type Role = OrganizationalRole
  | "manager"
  | "finance"
  | "asset"
  | "teacher"
  | "development"
  | "mezmur"
  | "student"
  | "department_member";

export interface User {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: Role;
  active: boolean;
  departmentId?: string;
  studentId?: string;
  classIds?: string[];
  lastLogin?: string;
  failedLogins: number;
  /** Optional profile photo (small data URL stored on-device). */
  photoUrl?: string | undefined;
  /** Set after an admin reset; the user must choose a new password at next sign-in. */
  mustChangePassword?: boolean;
  /** Owning school tenant id when scoped to a school. */
  tenantId?: string;
  schoolSlug?: string;
  /** On-device prototype credential; seeded sample accounts fall back to the demo password. */
  password?: string;
  /** Legacy staff account awaiting its first username and password. */
  credentialsPending?: boolean;
  /** External teachers registered through Education use only the teacher workspace. */
  teacherOnly?: boolean;
  createdAt: string;
}

export type AcademicYearStatus = "planned" | "active" | "closed";
export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: AcademicYearStatus;
}

export interface ClassLevel { id: string; name: string; }

export interface SchoolClass {
  id: string;
  /** Optional sub-levels the chairperson adds inside the class (e.g. ሀ / ለ). */
  sublevels?: ClassLevel[];
  name: string;
  level: string;
  division_id?: string;
  level_id?: string;
  academicYearId: string;
  teacherIds: string[];
  room: string;
  schedule: string;
  color: string;
}

export type Gender = "M" | "F";
export type StudentStatus = "active" | "inactive" | "archived" | "transferred" | "graduated" | "withdrawn";
export type EnrollmentStatus = "enrolled" | "promoted" | "repeated" | "graduated";

export interface Enrollment {
  /** Progression belongs to the destination, never overwriting source-year history. */
  fromAcademicYearId?: string;
  progression?: "promoted" | "repeated";
  division_id?: string;
  level_id?: string;
  academicYearId: string;
  classId: string;
  status: EnrollmentStatus;
}

export interface Student {
  division_id?: string;
  level_id?: string;
  id: string;
  personId?: string;
  code: string;
  /** Login username (የመግቢያ ስም), unique within the school. */
  username?: string;
  /** Initial sign-in password given at registration (on-device prototype). */
  password?: string;
  tenantId?: string;
  schoolSlug?: string;
  fullName: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  christianName: string;
  gender: Gender;
  birthDate: string;
  phone: string;
  address: string;
  guardianName: string;
  guardianPhone: string;
  guardianRelation: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  photoConsent: boolean;
  photoUrl?: string;
  classId: string;
  status: StudentStatus;
  joinDate: string;
  notes: string;
  enrollments: Enrollment[];
}

export type AttendanceStatus = "present" | "absent" | "late";
export type AttendanceSource = "membership" | "teacher";
export interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  source?: AttendanceSource;
}
export interface AttendanceSession {
  id: string;
  classId: string;
  academicYearId: string;
  date: string;
  sessionName: string;
  /** Tenant-owned lesson slot used to record this session. */
  scheduleId?: string;
  /** Selected weekday and start time (HH:MM) of the session. */
  day?: Weekday;
  time?: string;
  recordedBy: string;
  source?: AttendanceSource;
  recordedByRole?: Role;
  createdAt: string;
  clientUuid?: string;
  records: AttendanceRecord[];
}

export type AccountType = "cash" | "bank";
export interface Account {
  id: string;
  name: string;
  type: AccountType;
  bankName?: string;
  accountNumber?: string;
  openingBalance: number;
  /** Balance as stored by the server; compared against computed balance in reconciliation. */
  storedBalance: number;
}

export type CategoryKind = "income" | "expense";
export interface FinanceCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
}

export type TransactionType =
  | "Income"
  | "Expense"
  | "Reversal"
  | "Adjustment"
  | "TransferIn"
  | "TransferOut";
export type TransactionStatus = "Pending" | "Verified" | "Rejected" | "Reversed";
export type PaymentMethod = "cash" | "bank_transfer" | "mobile_money" | "cheque";

export interface Transaction {
  id: string;
  ref: string;
  type: TransactionType;
  /** +1 increases the account balance, -1 decreases it. Amount is always positive. */
  effect: 1 | -1;
  accountId: string;
  categoryId?: string;
  amount: number;
  date: string;
  description: string;
  paymentMethod: PaymentMethod;
  receiptNo?: string;
  receiptFile?: string;
  status: TransactionStatus;
  rejectReason?: string;
  originalTransactionId?: string;
  reason?: string;
  transferGroupId?: string;
  eventId?: string;
  projectId?: string;
  contributorId?: string;
  createdBy: string;
  createdAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface Contribution {
  id: string;
  studentId: string;
  /** Ethiopian period "YYYY-MM" */
  period: string;
  amount: number;
  paidDate: string;
  transactionId?: string;
}

export type AssetCondition = "new" | "good" | "fair" | "poor";
export interface AssetCategory {
  id: string;
  name: string;
  color: string;
}
export interface Asset {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  totalQuantity: number;
  damagedQuantity: number;
  condition: AssetCondition;
  location: string;
  unitValue: number;
  acquiredDate: string;
  notes: string;
}

export type IssueStatus = "issued" | "partial" | "returned";
export interface AssetIssue {
  id: string;
  assetId: string;
  quantity: number;
  recipientName: string;
  recipientType: "student" | "member";
  recipientId?: string;
  issueDate: string;
  dueDate: string;
  returnedQuantity: number;
  damagedOnReturn: number;
  missingOnReturn: number;
  returnDate?: string;
  status: IssueStatus;
  eventId?: string;
  note: string;
}

export interface AssetMaintenance {
  id: string;
  assetId: string;
  quantity: number;
  description: string;
  cost: number;
  date: string;
  vendor: string;
  status: "in_progress" | "completed";
}

export interface EventAllocation {
  id: string;
  eventId: string;
  assetId: string;
  quantity: number;
}

export interface Department {
  tenant_id?: string;
  standardKey?: string;
  active?: boolean;
  headUserId?: string;
  id: string;
  name: string;
  description: string;
  leaderName: string;
  color: string;
  icon: string;
}

export interface DepartmentMember {
  id: string;
  departmentId: string;
  name: string;
  roleTitle: string;
  phone: string;
  joinedDate: string;
}

export type ProjectStatus = "planned" | "active" | "completed" | "on_hold";
export interface DevProject {
  id: string;
  tenant_id?: string;
  title: string;
  description: string;
  goal: string;
  budget: number;
  spent: number;
  startDate: string;
  endDate: string;
  progress: number;
  status: ProjectStatus;
  leadName: string;
}

export interface ProgressReport {
  id: string;
  tenant_id?: string;
  projectId: string;
  date: string;
  progress: number;
  note: string;
  author: string;
}

export interface Mezmur {
  id: string;
  title: string;
  category: string;
  lyrics: string;
  author: string;
  audioUrl?: string;
  videoUrl?: string;
  published: boolean;
  createdAt: string;
}

export interface PracticeSchedule {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  mezmurIds: string[];
  trainer: string;
}

export type ArtsType = "drama" | "poem" | "mezmur" | "exhibition";
export interface ArtsProgram {
  id: string;
  title: string;
  type: ArtsType;
  date: string;
  description: string;
  status: "planned" | "rehearsing" | "done";
}

export type EventType = "festival" | "holiday" | "program" | "meeting" | "trip";
export interface SchoolEvent {
  id: string;
  title: string;
  type: EventType;
  startDate: string;
  endDate: string;
  location: string;
  description: string;
  budget: number;
  status: "planned" | "preparing" | "completed";
}

export type TaskStatus = "Pending" | "InProgress" | "Completed";
export type Priority = "low" | "normal" | "high";
export interface Task {
  id: string;
  tenant_id?: string;
  schoolSlug?: string;
  clientUuid?: string;
  title: string;
  description: string;
  assigneeName: string;
  assigneeUserId?: string;
  departmentId?: string;
  eventId?: string;
  dueDate: string;
  status: TaskStatus;
  priority: Priority;
  createdAt: string;
}

export type AnnouncementTargetType = "all" | "role" | "class" | "department" | "user";
export interface Announcement {
  id: string;
  tenant_id?: string;
  schoolSlug?: string;
  title: string;
  body: string;
  priority: "normal" | "urgent";
  targetType: AnnouncementTargetType;
  targetIds: string[];
  authorId: string;
  authorName: string;
  departmentId?: string;
  /** Arts event that generated this announcement, used to avoid notifying a participant twice. */
  eventId?: string;
  createdAt: string;
  readBy: string[];
}

export interface AppNotification {
  id: string;
  /** Recipient user id, or a role-wide notification */
  userId?: string;
  role?: Role;
  title: string;
  body: string;
  kind: "info" | "success" | "warning" | "danger";
  createdAt: string;
  read: boolean;
  link?: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  module: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  ip: string;
  createdAt: string;
}

export interface SystemSettings {
  schoolName: string;
  expenseThreshold: number;
  /** Deprecated fixed labels kept only for upgrading older saved data; new attendance uses lessonSchedules. */
  sessionNames: string[];
  defaultCalendar: "et" | "gc";
  defaultLanguage: "am" | "om" | "en";
  monthlyContribution: number;
  lastBackupAt: string;
  backupStatus: "ok" | "failed" | "running";
  acknowledgedExpenseIds: string[];
}

export type SyncKind = "teacher_save" | "attendance" | "attendance_correct" | "organization_save" | "task_create" | "task_update" | "asset_issue" | "asset_return" | "finance_payment" | "phase3_save" | "phase3_read" | "announcement_save" | "class_save" | "assessment_save" | "score_publish" | "schedule_save" | "schedule_remove" | "member_archive" | "member_reactivate" | "membership_document_upload" | "membership_document_archive" | "leadership_assign" | "leadership_transfer" | "leadership_end" | "leadership_policy_save" | "leadership_position_save" | "leadership_account_status" | "leadership_profile_update" | "leadership_password_reset";
export type SyncStatus = "pending" | "syncing" | "error" | "conflict" | "synced";
export interface SyncItem {
  clientUuid: string;
  kind: SyncKind;
  label: string;
  payload: unknown;
  createdAt: string;
  status: SyncStatus;
  error?: string;
  /** Tenant isolation metadata (mirrors the backend columns). */
  tenant_id: string | null;
  school_slug: string | null;
  user_id: string | null;
  sync_status: ServerSyncStatus;
  /** Financial records stay unverified until the server confirms them. */
  pending_verification: boolean;
}
export type ServerSyncStatus = "pending" | "synced" | "conflict" | "failed";

export interface EducationalDivision {
  id: string; tenant_id: string; name: string; order: number; active: boolean; archived: boolean;
}
export interface EducationalLevel extends EducationalDivision { division_id: string; }
export type OrganizationChange =
  | { entity: "department"; record: Department }
  | { entity: "division"; record: EducationalDivision }
  | { entity: "level"; record: EducationalLevel };

// ---------- Phase 2: Membership & Education departments ----------
export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type TeacherStatus = "active" | "inactive";
export interface Teacher {
  id: string;
  tenant_id: string;
  code: string;
  fullName: string;
  phone: string;
  gender: Gender;
  status: TeacherStatus;
  classIds: string[];
  /** Optional "classId:levelId" picks; a class without picks covers all its levels. */
  levelKeys?: string[];
  /** Linked sign-in account (users[].id), optional. */
  userId?: string;
  studentId?: string;
  clientUuid?: string;
  joinDate: string;
}
export interface LessonSchedule {
  id: string;
  tenant_id: string;
  academicYearId: string;
  classId: string;
  division_id?: string;
  level_id?: string;
  teacherId: string;
  subject: string;
  day: Weekday;
  /** "HH:MM" 24h */
  start: string;
  end: string;
  room: string;
}
export type TeacherSessionStatus = "completed" | "absent" | "late";
export interface TeacherAttendance {
  id: string;
  tenant_id: string;
  teacherId: string;
  scheduleId?: string;
  date: string;
  status: TeacherSessionStatus;
}
export interface Assessment {
  id: string;
  tenant_id: string;
  academicYearId: string;
  classId: string;
  studentId: string;
  /** Optional level inside the class. */
  level_id?: string;
  subject: string;
  /** Continuous assessment, out of 40. */
  coursework: number;
  /** Final exam, out of 60. */
  exam: number;
  /** Optional teacher-defined assessment items with custom point values; when present they replace the 40/60 split. */
  items?: AssessmentItem[];
}
export interface AssessmentItem { id: string; label: string; score: number; max: number }
export interface RoleHolder {
  id: string;
  tenant_id: string;
  studentId: string;
  departmentId?: string;
  roleTitle: string;
  meetingsHeld: number;
  meetingsAttended: number;
  /** Assignment start date; the student's own account and academic records never change. */
  since: string;
  expectedEndDate?: string;
  /** Set when the term ends, a transfer happens or the holder is removed; history is kept. */
  endDate?: string;
  /** Missing on legacy rows, which count as active. */
  status?: LeadershipStatus;
}
export type LeadershipStatus = "active" | "completed" | "transferred" | "removed";
