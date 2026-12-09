import { ensureChairpersonStudent } from '@/lib/rules/chairperson-student';
import { studentYearLocked } from "@/lib/rules/student-years";
import type { HistoryMutation } from "@/features/historical-data/types/part2";
import { historyMutationError } from "@/features/historical-data/rules/part2Rules";
import { historicalRawData } from "@/features/historical-data/services/historicalDataService";
import { datePeriodLocked, isPeriodLocked, financialEntryError } from "@/features/historical-data/rules/part3Rules";
import { academicYearOf } from "@/features/historical-data/rules/historicalRules";
import type { PeriodKind } from "@/features/historical-data/types/part3";
import { toast } from "sonner";
import { cleanOrphanDepartmentHeads } from "@/lib/rules/department-head-cleanup";
import { externalTeacherUsername, resolveExternalTeacherUsername, studentTeacherIdentity, studentTeachingActor, studentTeachingAppointmentBlocked } from "@/lib/rules/teacher-registration";
import { seedDemoDepartmentHeads } from '@/lib/rules/demo-department-heads';
import { taskManageAllowed, taskRecipients, taskVisibleToUser, type TaskInput } from '@/lib/rules/tasks';
import type { Phase3Record } from "@/types/phase3";
import type { MembershipEnrollment, MembershipEvent, StudentDocument } from "@/features/membership/types/membership.types";
import type { LeadershipAssignment, LeadershipPolicy, LeadershipPosition } from "@/features/leadership/types/leadership.types";
import { archiveMember, reactivateMember } from "@/features/membership/services/membershipService";
import { assignLeader, endLeadershipAssignment, transferLeadershipAssignment } from "@/features/leadership/services/leadershipService";
import { prepareScoreResults, type ScorePublication } from '@/lib/rules/score-publication';
import { seedPhase3 } from "@/lib/rules/phase3-seed";
import { phase3Error, nextDocumentVersion, moduleForKind as moduleForRecord, messagePublished, audienceIncludes } from "@/lib/rules/phase3";
import { announcementVisibleToUser } from "@/lib/rules/announcements";
import { classOrganization, organizationError, upgradeOrganization } from "@/lib/rules/organization";
import { can } from "@/lib/permissions";
import { STAFF_ROLES, credentialError, generateTempPassword } from "@/lib/rules/accounts";
import { isSchoolManager } from "@/lib/rules/roles";
import { upgradeSchoolDomain } from "@/lib/rules/domain-migration";
import { canSaveClass } from "@/lib/rules/school-domain";
import { canManageClasses } from "@/lib/rules/classes";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import * as seed from "@/data/mock";
import { t } from "@/i18n";
import { baseStudentUsername, isValidUsername, normalizeUsername, studentUsername, takenUsernames, uniqueUsername } from "@/lib/rules/student-username";
import { uuid } from "@/lib/format";
import { academicYearDates, ethToIso, todayIso } from "@/lib/ethiopian-calendar";
import { addAcademicPeriod, applyAcademicPeriodStatus, stripSeedAcademicYears } from "@/lib/rules/academic-periods";
import {
  buildReversal,
  effectForType,
  validateCorrection,
  type CorrectionError,
} from "@/lib/rules/finance";
import {
  allocatableForEvent,
  applyReturn,
  availableQuantity,
  validateReturn,
  type ReturnInput,
} from "@/lib/rules/assets";
import { attendanceScheduleOptions, attendanceSessionName, manualSessionName, SESSION_DAYS, validSessionTime, attendanceSource, attendanceRoster, findSessionConflict } from "@/lib/rules/attendance";
import type { AttendanceInput } from "@/services/api";
import { activatePhase2Samples } from "@/lib/rules/phase2-seed";
import { completeReportSamples, restoreReportSamples } from "@/lib/rules/report-seed";
import { canAssignTeachers, findScheduleConflict, teacherCanEnterScore, validScore, type ScheduleDraft } from "@/lib/rules/education";
import { inTenant } from "@/lib/rules/login";
import { departmentWorkspaceActor, leadershipScopeFor, permittedWorkspaceAssignments, workspaceAssignments } from "@/lib/rules/department-workspace";
import { assignmentPermissions, departmentKey, type DepartmentKey } from "@/lib/rules/leadership-assignments";
import { teacherCovers } from "@/lib/rules/classes";
import { nextStudentCode } from "@/lib/rules/membership";
import type { StudentStatus, TeacherSessionStatus } from "@/types/models";
import { useAuth } from "./auth";
import { useTenant } from "./tenant";
import { usePlatform } from "./platform";
import { managerToUser } from "@/lib/rules/schools";
import {
  DEFAULT_TENANT_ID,
  DEFAULT_TENANT_SLUG,
  isDemoTenant,
  LEGACY_DB_KEY,
  tenantDbKey,
} from "@/lib/rules/tenant-data";
import type { School } from "@/types/tenant";
import type {
  AcademicYear,
  Account,
  Announcement,
  AppNotification,
  ArtsProgram,
  Asset,
  AssetCategory,
  AssetIssue,
  AssetMaintenance,
  AttendanceRecord,
  AttendanceSession,
  AuditLog,
  Contribution,
  Department,
  EducationalDivision,
  EducationalLevel,
  OrganizationChange,
  DepartmentMember,
  DevProject,
  EventAllocation,
  FinanceCategory,
  Mezmur,
  PaymentMethod,
  PracticeSchedule,
  ProgressReport,
  SchoolClass,
  SchoolEvent,
  Student,
  SystemSettings,
  Task,
  TaskStatus,
  Transaction,
  User,
  Teacher,
  LessonSchedule,
  TeacherAttendance,
  Assessment,
  RoleHolder,
} from "@/types/models";

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string): Result<never> => ({ ok: false, error });

const correctionMessage: Record<CorrectionError, string> = {
  not_verified: t.errors.notVerified,
  already_reversed: t.errors.alreadyReversed,
  is_correction: t.errors.isCorrection,
  reason_required: t.errors.reasonRequired,
  amount_invalid: t.errors.amountInvalid,
};

export interface DbData {
  historyMutations: HistoryMutation[];
  membershipEnrollments: MembershipEnrollment[];
  membershipEvents: MembershipEvent[];
  studentDocuments: StudentDocument[];
  leadershipPositions: LeadershipPosition[];
  leadershipPolicies: LeadershipPolicy[];
  leadershipAssignments: LeadershipAssignment[];
  phase3Records: Phase3Record[];
  users: User[];
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  students: Student[];
  attendanceSessions: AttendanceSession[];
  accounts: Account[];
  financeCategories: FinanceCategory[];
  transactions: Transaction[];
  contributions: Contribution[];
  assetCategories: AssetCategory[];
  assets: Asset[];
  assetIssues: AssetIssue[];
  assetMaintenance: AssetMaintenance[];
  eventAllocations: EventAllocation[];
  departments: Department[];
  divisions: EducationalDivision[];
  levels: EducationalLevel[];
  departmentMembers: DepartmentMember[];
  devProjects: DevProject[];
  progressReports: ProgressReport[];
  mezmurs: Mezmur[];
  practiceSchedules: PracticeSchedule[];
  artsPrograms: ArtsProgram[];
  events: SchoolEvent[];
  tasks: Task[];
  announcements: Announcement[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  teachers: Teacher[];
  lessonSchedules: LessonSchedule[];
  teacherAttendance: TeacherAttendance[];
  assessments: Assessment[];
  scorePublications: ScorePublication[];
  roleHolders: RoleHolder[];
  settings: SystemSettings;
}

export function seedData(): DbData {
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const data: DbData = clone({
    historyMutations: [],
    membershipEnrollments: [],
    membershipEvents: [],
    studentDocuments: [],
    leadershipPositions: [],
    leadershipPolicies: [],
    leadershipAssignments: [],
    phase3Records: [],
    users: seed.users,
    academicYears: seed.academicYears,
    classes: seed.classes,
    students: seed.students,
    attendanceSessions: seed.attendanceSessions,
    accounts: seed.accounts,
    financeCategories: seed.financeCategories,
    transactions: seed.transactions,
    contributions: seed.contributions,
    assetCategories: seed.assetCategories,
    assets: seed.assets,
    assetIssues: seed.assetIssues,
    assetMaintenance: seed.assetMaintenance,
    eventAllocations: seed.eventAllocations,
    departments: seed.departments,
    divisions: [],
    levels: [],
    departmentMembers: seed.departmentMembers,
    devProjects: seed.devProjects,
    progressReports: seed.progressReports,
    mezmurs: seed.mezmurs,
    practiceSchedules: seed.practiceSchedules,
    artsPrograms: seed.artsPrograms,
    events: seed.events,
    tasks: seed.tasks,
    announcements: seed.announcements.map((announcement) => ({ ...announcement, tenant_id: DEFAULT_TENANT_ID, schoolSlug: DEFAULT_TENANT_SLUG })),
    notifications: seed.notifications,
    auditLogs: seed.auditLogs,
    teachers: [],
    lessonSchedules: [],
    teacherAttendance: [],
    assessments: [],
    scorePublications: [],
    roleHolders: [],
    settings: seed.defaultSettings,
  });
  delete (data as Partial<DbData>).divisions;
  delete (data as Partial<DbData>).levels;
  upgradeOrganization(data, DEFAULT_TENANT_ID);
  delete (data as Partial<DbData>).phase3Records;
  seedPhase3(data, DEFAULT_TENANT_ID);
  return cleanOrphanDepartmentHeads(data, DEFAULT_TENANT_ID);
}

/**
 * Starting records for a school. Only Baja (and legacy null scope) receives the pre-seeded legacy
 * sample dataset and sample users; every other school starts clean with 3 default classes and its manager.
 */
function rawTenantSeedData(
  school: (Pick<School, "slug" | "schoolName"> & Partial<Pick<School, "id">>) | null | undefined,
  manager?: User,
): DbData {
  const base = seedData();
  const tenantId = school?.id ?? DEFAULT_TENANT_ID;
  if (!school) {
    return {
      ...base,
      users: base.users.map((u) => ({ ...u, tenantId })),
    };
  }
  const settings = { ...base.settings, schoolName: school.schoolName };
  if (isDemoTenant(school.slug)) {
    const users = base.users.map((u) => ({ ...u, tenantId }));
    if (manager && !users.some((u) => u.id === manager.id)) {
      users.push({ ...manager, tenantId });
    }
    return { ...base, users, settings };
  }
  return {
    ...base,
    phase3Records: [],
    membershipEnrollments: [],
    membershipEvents: [],
    studentDocuments: [],
    leadershipPositions: [],
    leadershipPolicies: [],
    leadershipAssignments: [],
    users: manager ? [{ ...manager, tenantId }] : [],
    // New schools never inherit another school's academic years; they add their own in Year closing.
    academicYears: [],
    // New schools start without classes; the chairperson creates their own names and levels.
    classes: [],
    lessonSchedules: [],
    assessments: [],
    teachers: [],
    students: [],
    attendanceSessions: [],
    accounts: [],
    transactions: [],
    contributions: [],
    assets: [],
    assetIssues: [],
    assetMaintenance: [],
    eventAllocations: [],
    departments: [],
    departmentMembers: [],
    devProjects: [],
    progressReports: [],
    mezmurs: [],
    practiceSchedules: [],
    artsPrograms: [],
    events: [],
    tasks: [],
    announcements: [],
    notifications: [],
    auditLogs: [],
    settings,
  };
}

/** Remove untouched generic department samples that older versions seeded into non-demo schools. */
export function stripGenericPhase3Samples(data: Partial<DbData>, tenantId: string): void {
  if (!Array.isArray(data.phase3Records)) return;
  data.phase3Records = data.phase3Records.filter(r => !(r.id.startsWith(`${tenantId}-p3-`) && r.version === 1 && r.versions.length === 0 && r.updatedAt === r.createdAt));
}

function seedMembershipModule(data: Partial<DbData>, tenantId: string, withDemo: boolean): void {
  if (Array.isArray(data.students)) {
    data.students = data.students.map((student) => ({ ...student, personId: student.personId ?? student.id }));
  }
  if (withDemo && data.students && data.classes?.length && data.academicYears?.length) {
    const activeYear = data.academicYears.find((year) => year.status === "active") ?? data.academicYears[0]!;
    const previousYear = data.academicYears.find((year) => year.status === "closed") ?? activeYear;
    const sampleClass = data.classes[0]!;
    const slug = data.students.find((student) => student.schoolSlug)?.schoolSlug ?? DEFAULT_TENANT_SLUG;
    const archivedId = "sample-membership-archived";
    const returningId = "sample-membership-returning";
    const samples: Student[] = [
      {
        id: archivedId, personId: "person-sample-membership-archived", code: "ቅሚ-ARCH-001",
        tenantId, schoolSlug: slug, fullName: "ሚሊዮን አበበ", firstName: "ሚሊዮን", lastName: "አበበ",
        christianName: "ገብረ ሚካኤል", gender: "M", birthDate: "2014-06-10", phone: "",
        address: "", guardianName: "", guardianPhone: "", guardianRelation: "", photoConsent: false,
        classId: sampleClass.id, status: "archived", joinDate: previousYear.startDate, notes: "",
        enrollments: [{ academicYearId: previousYear.id, classId: sampleClass.id, status: "enrolled" }],
      },
      {
        id: returningId, personId: "person-sample-membership-returning", code: "ቅሚ-RET-001",
        tenantId, schoolSlug: slug, fullName: "ማርታ ኃይሉ", firstName: "ማርታ", lastName: "ኃይሉ",
        christianName: "ሩት", gender: "F", birthDate: "2012-03-15", phone: "",
        address: "", guardianName: "", guardianPhone: "", guardianRelation: "", photoConsent: false,
        classId: sampleClass.id, status: "active", joinDate: previousYear.startDate, notes: "",
        enrollments: [
          { academicYearId: previousYear.id, classId: sampleClass.id, status: "enrolled" },
          { academicYearId: activeYear.id, classId: sampleClass.id, status: "enrolled" },
        ],
      },
    ];
    const existing = new Set(data.students.map((student) => student.id));
    data.students.push(...samples.filter((student) => !existing.has(student.id)));
  }
  if (!Array.isArray(data.membershipEnrollments) || data.membershipEnrollments.length === 0) {
    data.membershipEnrollments = (data.students ?? []).flatMap((student) =>
      (student.enrollments ?? []).map((enrollment, index): MembershipEnrollment => ({
        id: `${student.id}-enrollment-${index + 1}`,
        tenant_id: tenantId,
        studentId: student.id,
        academicYearId: enrollment.academicYearId,
        classId: enrollment.classId,
        enrollmentDate: student.joinDate,
        status: enrollment.status === "graduated" ? "graduated" : student.status === "active" ? "active" : student.status,
        ...(enrollment.division_id ? { divisionId: enrollment.division_id } : {}),
        ...(enrollment.level_id ? { levelId: enrollment.level_id } : {}),
      })),
    );
  }
  data.membershipEvents ??= [];
  data.studentDocuments ??= [];
  data.leadershipPositions ??= [];
  data.leadershipPolicies ??= [];
  data.leadershipAssignments ??= [];
  if (data.leadershipPolicies.length === 0) {
    data.leadershipPolicies = [{
      id: `${tenantId}-leadership-policy`,
      tenant_id: tenantId,
      allowMultipleAssignments: false,
      maxActiveAssignments: 1,
      allowSameDepartmentMultiple: false,
      incompatiblePositionPairs: [],
      isActive: true,
    }];
  }
  if (!withDemo) return;

  const activeYear = data.academicYears?.find((year) => year.status === "active");
  const previousYear = data.academicYears?.find((year) => year.status === "closed");
  const archived = data.students?.find((student) => student.id === "sample-membership-archived");
  const returning = data.students?.find((student) => student.id === "sample-membership-returning");
  const sampleEnrollments: MembershipEnrollment[] = [
    ...(archived ? [{
      id: "sample-membership-archived-enrollment", tenant_id: tenantId, studentId: archived.id,
      academicYearId: previousYear?.id ?? activeYear?.id ?? "", classId: archived.classId,
      enrollmentDate: archived.joinDate, endDate: "2025-06-30", status: "archived" as const,
    }] : []),
    ...(returning && previousYear && activeYear ? [
      {
        id: "sample-membership-returning-old", tenant_id: tenantId, studentId: returning.id,
        academicYearId: previousYear.id, classId: returning.classId,
        enrollmentDate: returning.joinDate, endDate: previousYear.endDate, status: "archived" as const,
      },
      {
        id: "sample-membership-returning-current", tenant_id: tenantId, studentId: returning.id,
        academicYearId: activeYear.id, classId: returning.classId,
        enrollmentDate: activeYear.startDate, status: "active" as const,
      },
    ] : []),
  ];
  const sampleHistoryAlreadyExists = data.membershipEvents.some((event) => event.id.startsWith("sample-membership-"));
  if (!sampleHistoryAlreadyExists) {
    const sampleIds = new Set([archived?.id, returning?.id].filter((id): id is string => !!id));
    data.membershipEnrollments = data.membershipEnrollments.filter((row) => !sampleIds.has(row.studentId));
  }
  for (const sample of sampleEnrollments) {
    if (!data.membershipEnrollments.some((row) => row.id === sample.id)) {
      data.membershipEnrollments.push(sample);
    }
  }
  const sampleEvents: MembershipEvent[] = [
    ...(archived ? [
      { id: "sample-membership-archived-registration", tenant_id: tenantId, studentId: archived.id, type: "registered" as const, date: archived.joinDate, reason: "" },
      { id: "sample-membership-archived-event", tenant_id: tenantId, studentId: archived.id, type: "archived" as const, date: "2025-06-30", reason: t.membershipLeadership.sampleTransferReason },
    ] : []),
    ...(returning ? [
      { id: "sample-membership-returning-registration", tenant_id: tenantId, studentId: returning.id, type: "registered" as const, date: returning.joinDate, reason: "" },
      { id: "sample-membership-returning-exit", tenant_id: tenantId, studentId: returning.id, type: "archived" as const, date: previousYear?.endDate ?? returning.joinDate, reason: t.membershipLeadership.sampleExitReason },
      { id: "sample-membership-returning-reactivation", tenant_id: tenantId, studentId: returning.id, type: "reactivated" as const, date: activeYear?.startDate ?? todayIso(), reason: t.membershipLeadership.sampleReturnReason },
    ] : []),
  ];
  for (const sample of sampleEvents) {
    if (!data.membershipEvents.some((row) => row.id === sample.id)) data.membershipEvents.push(sample);
  }

  const departments = data.departments ?? [];
  const positions: LeadershipPosition[] = [
    { id: "lp-chair", tenant_id: tenantId, departmentId: departments[0]?.id ?? "", name: "ሰብሳቢ", active: true, studentRequired: true },
    { id: "lp-secretary", tenant_id: tenantId, departmentId: departments[1]?.id ?? departments[0]?.id ?? "", name: "ጸሐፊ", active: true, studentRequired: true },
    { id: "lp-finance", tenant_id: tenantId, departmentId: departments[2]?.id ?? departments[0]?.id ?? "", name: "የፋይናንስ ኃላፊ", active: true, studentRequired: true },
  ].filter((position) => !!position.departmentId);
  if (data.leadershipPositions.length === 0) data.leadershipPositions = positions;
  if (data.leadershipAssignments.length === 0) {
    const activeYear = data.academicYears?.find((year) => year.status === "active");
    const student = data.students?.find((row) => row.status === "active");
    const position = data.leadershipPositions[0];
    if (student && activeYear && position) {
      data.leadershipAssignments = [{
        id: `${tenantId}-sample-leader`,
        tenant_id: tenantId,
        studentId: student.id,
        departmentId: position.departmentId,
        positionId: position.id,
        startDate: activeYear.startDate,
        status: "active",
        approvedBy: "school-manager",
        notes: t.membershipLeadership.sampleNote,
      }];
    }
  }
  if (data.leadershipAssignments.length > 0 && previousYear && data.leadershipPositions[1]) {
    const leader = data.leadershipAssignments[0];
    if (leader && !data.leadershipAssignments.some((row) => row.id === `${tenantId}-sample-history`)) {
      data.leadershipAssignments.push({
        id: `${tenantId}-sample-history`,
        tenant_id: tenantId,
        studentId: leader.studentId,
        departmentId: data.leadershipPositions[1].departmentId,
        positionId: data.leadershipPositions[1].id,
        startDate: previousYear.startDate,
        endDate: previousYear.endDate,
        status: "completed",
        reason: "የቆይታ ጊዜ ተጠናቋል",
      });
    }
  }
}

export function tenantSeedData(school: (Pick<School, "slug" | "schoolName"> & Partial<Pick<School, "id">>) | null | undefined, manager?: User): DbData {
  const data = rawTenantSeedData(school, manager);
  const tenantId = school?.id ?? DEFAULT_TENANT_ID;
  const schoolSlug = school?.slug ?? DEFAULT_TENANT_SLUG;
  data.students = data.students.map((student) => ({
    ...student,
    tenantId: student.tenantId ?? tenantId,
    schoolSlug: student.schoolSlug ?? schoolSlug,
  }));
  data.divisions = data.divisions.map(d => ({ ...d, tenant_id: tenantId }));
  data.levels = data.levels.map(l => ({ ...l, tenant_id: tenantId }));
  upgradeOrganization(data, tenantId);
  activatePhase2Samples(data, tenantId);
  seedMembershipModule(data, tenantId, !!school && isDemoTenant(school.slug));
  delete (data as Partial<DbData>).phase3Records;
  // Only demo schools get department samples; a new school's ግንኙነት/ኪነ-ጥበብ/መዝሙር/ጸሐፊ lists start empty.
  if (school && !isDemoTenant(school.slug)) data.phase3Records = [];
  else seedPhase3(data, tenantId);
  if (school && isDemoTenant(school.slug)) completeReportSamples(data, tenantId, school.slug);
  seedDemoDepartmentHeads(data, tenantId, schoolSlug);
  if (school) ensureChairpersonStudent(data, { id: tenantId, slug: schoolSlug });
  return data;
}

/** Storage key of the school whose records are currently loaded. */
let activeDbKey = LEGACY_DB_KEY;
/** Slug of the school whose storage slot is currently targeted (used during rehydrate/migrate). */
let activeDbSlug: string | null = null;

export type NewStudent = Omit<Student, "id" | "code" | "enrollments" | "status" | "joinDate"> &
  Partial<Pick<Student, "joinDate">>;

export interface NewTransaction {
  type: "Income" | "Expense";
  accountId: string;
  categoryId: string;
  amount: number;
  date: string;
  description: string;
  paymentMethod: PaymentMethod;
  receiptNo?: string;
  receiptFile?: string;
  eventId?: string;
  projectId?: string;
  contributorId?: string;
  clientUuid?: string;
}

export interface Promotion {
  studentId: string;
  toClassId: string;
  status: "promoted" | "repeated" | "graduated";
}

interface DbActions {
  /** Slug of the school whose records are loaded (null = legacy single-school demo). Not persisted. */
  tenantSlug: string | null;
  /** Tenant ID of the school whose records are loaded (null = legacy single-school demo). Not persisted. */
  tenantId: string | null;
  /** Loads the given school's own records (or a fresh dataset), so nothing crosses schools. */
  activateTenant: (school: School | null, manager?: User) => void;
  resetDemo: () => void;
  restoreReportDemo: () => boolean;
  saveHistoryMutation: (mutation: HistoryMutation) => Result;
  savePhase3: (record: Phase3Record) => Result<Phase3Record>;
  markPhase3Read: (id: string) => Result;
  logAudit: (module: string, action: string, entity: string, entityId: string, details: string) => void;

  // Users & admin
  addUser: (u: Omit<User, "id" | "failedLogins" | "createdAt">) => Result<User>;
  updateUser: (id: string, patch: Partial<User>) => void;
  toggleUserActive: (id: string) => void;
  setLeaderAccountActive: (studentId: string, active: boolean, reason: string) => Result;
  updateLeaderProfile: (studentId: string, profile: { fullName: string; phone: string; email: string }) => Result;
  resetLeaderPassword: (studentId: string, temporaryPassword: string) => Result;
  /** Returns the one-time temporary password; it is shown once and never stored. */
  resetPassword: (id: string) => string;
  /** Chairperson sets (or replaces) a staff member's username and password; clears the pending state. */
  setUserCredentials: (id: string, username: string, password: string) => Result;
  /** Suspend (false) or reactivate (true) a student and their linked sign-in account. */
  setStudentActive: (id: string, active: boolean) => void;
  bulkCreateStudentAccounts: (studentIds: string[]) => Result<number>;
  addAcademicYear: (y: Omit<AcademicYear, "id" | "status">) => void;
  activateAcademicYear: (id: string) => void;
  closeAcademicYear: (id: string) => Result;
  updateAcademicYear: (id: string, patch: Partial<Omit<AcademicYear, "id" | "status">>) => void;
  updateSettings: (patch: Partial<SystemSettings>) => void;
  runBackup: () => void;

  // Students & classes
  /** withAccount=false registers the member without an online login (created later on demand). */
  registerStudent: (s: NewStudent, opts?: { withAccount?: boolean }) => Result<Student>;
  /** Creates the online login for an already-registered student; returns the one-time password. */
  createStudentLogin: (studentId: string, username?: string) => Result<{ username: string; password: string }>;
  setStudentStatus: (id: string, status: StudentStatus) => void;
  archiveStudentMember: (input: { studentId: string; date: string; reason: string; approvedBy?: string; notes?: string; eventId?: string }) => Result;
  reactivateStudentMember: (input: { studentId: string; date: string; academicYearId: string; classId: string; divisionId?: string; levelId?: string; reason?: string; restoreAccount: boolean; eventId?: string; enrollmentId?: string }) => Result;
  saveStudentDocument: (input: StudentDocument) => Result<StudentDocument>;
  archiveStudentDocument: (id: string) => Result;
  setStudentDocumentSyncStatus: (id: string, status: StudentDocument["syncStatus"], serverDocumentId?: string) => void;
  saveLeadershipPosition: (input: Omit<LeadershipPosition, "tenant_id"> & { tenant_id?: string }) => Result<LeadershipPosition>;
  saveLeadershipPolicy: (input: Omit<LeadershipPolicy, "tenant_id"> & { tenant_id?: string }) => Result<LeadershipPolicy>;
  assignStudentLeader: (input: Omit<LeadershipAssignment, "tenant_id" | "status"> & { status?: "active" }) => Result<LeadershipAssignment>;
  transferStudentLeader: (assignmentId: string, input: Omit<LeadershipAssignment, "tenant_id" | "status" | "startDate" | "endDate" | "reason" | "transferredToId"> & { transferDate: string }) => Result<LeadershipAssignment>;
  endStudentLeadership: (assignmentId: string, input: { endDate: string; status: "completed" | "removed"; reason: string; approvedBy?: string; notes?: string }) => Result;
  saveTeacher: (input: Omit<Teacher, "id" | "tenant_id" | "code"> & { id?: string }, opts?: { username?: string }) => Result<Teacher>;
  saveSchedule: (input: Omit<LessonSchedule, "id" | "tenant_id"> & { id?: string }) => Result<LessonSchedule>;
  removeSchedule: (id: string) => Result;
  recordTeacherAttendance: (input: { teacherId: string; date: string; status: TeacherSessionStatus; scheduleId?: string }) => Result;
  saveAssessment: (input: Omit<Assessment, "id" | "tenant_id">) => Result<Assessment>;
  publishScores: (input: ScorePublication) => Result<ScorePublication>;
  saveRoleHolder: (input: Omit<RoleHolder, "id" | "tenant_id"> & { id?: string }) => Result<RoleHolder>;
  updateStudent: (id: string, patch: Partial<Student>, academicYearId?: string) => void;
  importStudents: (rows: NewStudent[]) => Result<number>;
  promoteStudents: (toYearId: string, promotions: Promotion[], fromYearId?: string) => Result<number>;
  addClass: (c: Omit<SchoolClass, "id">) => void;
  updateClass: (id: string, patch: Partial<SchoolClass>) => void;
  /** Idempotent create-or-update by id; chairperson only. */
  saveClass: (c: SchoolClass) => Result<null>;

  // Attendance
  submitAttendance: (input: AttendanceInput) => Result<AttendanceSession>;
  correctAttendance: (sessionId: string, records: AttendanceRecord[], reason: string) => Result;

  // Finance
  addTransaction: (input: NewTransaction) => Result<Transaction>;
  verifyTransaction: (id: string) => Result;
  rejectTransaction: (id: string, reason: string) => Result;
  reverseTransaction: (id: string, reason: string) => Result<Transaction>;
  adjustTransaction: (id: string, input: { amount: number; effect: 1 | -1; reason: string }) => Result<Transaction>;
  transferFunds: (input: { fromId: string; toId: string; amount: number; date: string; description: string }) => Result;
  addAccount: (a: Omit<Account, "id" | "storedBalance">) => void;
  addFinanceCategory: (c: Omit<FinanceCategory, "id">) => void;
  recordContribution: (input: { studentId: string; period: string; amount: number; accountId: string }) => Result;
  acknowledgeExpense: (id: string) => void;

  // Assets
  addAsset: (a: Omit<Asset, "id" | "code">) => Result<Asset>;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  addAssetCategory: (c: Omit<AssetCategory, "id">) => void;
  issueAsset: (input: Omit<AssetIssue, "id" | "returnedQuantity" | "damagedOnReturn" | "missingOnReturn" | "status">) => Result<AssetIssue>;
  returnAsset: (issueId: string, input: ReturnInput) => Result;
  recordDamage: (assetId: string, quantity: number, note: string) => Result;
  recordMissing: (assetId: string, quantity: number, note: string) => Result;
  addMaintenance: (m: Omit<AssetMaintenance, "id" | "status">) => Result;
  completeMaintenance: (id: string) => void;
  allocateToEvent: (eventId: string, assetId: string, quantity: number) => Result;
  removeAllocation: (id: string) => void;

  applyOrganizationChange: (change: OrganizationChange) => Result;

  // Departments, development, mezmur
  addDepartment: (d: Omit<Department, "id">) => void;
  addDepartmentMember: (m: Omit<DepartmentMember, "id">) => void;
  removeDepartmentMember: (id: string) => void;
  addProject: (p: Omit<DevProject, "id" | "spent" | "progress">) => Result<void>;
  updateProjectProgress: (projectId: string, progress: number, note: string) => void;
  updateProject: (id: string, patch: Partial<DevProject>) => Result<void>;
  addMezmur: (m: Omit<Mezmur, "id" | "createdAt">) => Mezmur;
  updateMezmur: (id: string, patch: Partial<Mezmur>) => void;
  addPractice: (p: Omit<PracticeSchedule, "id">) => void;
  addArtsProgram: (p: Omit<ArtsProgram, "id">) => void;
  updateArtsProgram: (id: string, patch: Partial<ArtsProgram>) => void;

  // Events, tasks, announcements
  addEvent: (e: Omit<SchoolEvent, "id">) => Result<void>;
  updateEvent: (id: string, patch: Partial<SchoolEvent>) => Result<void>;
  addTask: (tk: TaskInput) => Result<Task>;
  updateTaskStatus: (id: string, status: TaskStatus) => Result;
  addAnnouncement: (a: Omit<Announcement, "id" | "createdAt" | "readBy" | "authorId" | "authorName">) => Result<Announcement>;
  saveAnnouncement: (announcement: Announcement) => Result<Announcement>;
  validateAnnouncement: (announcement: Announcement) => Result<null>;
  markAnnouncementRead: (id: string) => Result;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (ids: string[]) => void;
  pushNotification: (n: Omit<AppNotification, "id" | "createdAt" | "read">) => void;
}

export type DbState = DbData & DbActions;

function nowIso() {
  return new Date().toISOString().slice(0, 19);
}

function membershipError(error: string): string {
  return t.membershipLeadership.errors[error as keyof typeof t.membershipLeadership.errors] ?? t.validation.invalid;
}

function leadershipError(error: string): string {
  return t.membershipLeadership.errors[error as keyof typeof t.membershipLeadership.errors] ?? t.validation.invalid;
}

function currentActor(users: User[]) {
  const id = useAuth.getState().userId ?? "system";
  const u = users.find((x) => x.id === id);
  return { id, name: u?.fullName ?? "ሥርዓት" };
}

const LEGACY_SEED_IDS = {
  users: new Set(seed.users.map((x) => x.id)),
  students: new Set(seed.students.map((x) => x.id)),
  attendanceSessions: new Set(seed.attendanceSessions.map((x) => x.id)),
  accounts: new Set(seed.accounts.map((x) => x.id)),
  transactions: new Set(seed.transactions.map((x) => x.id)),
  contributions: new Set(seed.contributions.map((x) => x.id)),
  assets: new Set(seed.assets.map((x) => x.id)),
  assetIssues: new Set(seed.assetIssues.map((x) => x.id)),
  assetMaintenance: new Set(seed.assetMaintenance.map((x) => x.id)),
  eventAllocations: new Set(seed.eventAllocations.map((x) => x.id)),
  departments: new Set(seed.departments.map((x) => x.id)),
  departmentMembers: new Set(seed.departmentMembers.map((x) => x.id)),
  devProjects: new Set(seed.devProjects.map((x) => x.id)),
  progressReports: new Set(seed.progressReports.map((x) => x.id)),
  mezmurs: new Set(seed.mezmurs.map((x) => x.id)),
  practiceSchedules: new Set(seed.practiceSchedules.map((x) => x.id)),
  artsPrograms: new Set(seed.artsPrograms.map((x) => x.id)),
  events: new Set(seed.events.map((x) => x.id)),
  tasks: new Set(seed.tasks.map((x) => x.id)),
  announcements: new Set(seed.announcements.map((x) => x.id)),
  notifications: new Set(seed.notifications.map((x) => x.id)),
  auditLogs: new Set(seed.auditLogs.map((x) => x.id)),
} as const;

function stripBajaSeedFromTenant(data: Partial<DbData>): void {
  const drop = <T extends { id: string }>(arr: T[], ids: ReadonlySet<string>): T[] =>
    arr.filter((x) => !ids.has(x.id));
  if (data.users) data.users = drop(data.users, LEGACY_SEED_IDS.users);
  if (data.classes) {
    data.classes = data.classes.map((c) => ({
      ...c,
      teacherIds: c.teacherIds.filter((id) => !LEGACY_SEED_IDS.users.has(id)),
    }));
  }
  if (data.students) data.students = drop(data.students, LEGACY_SEED_IDS.students);
  if (data.attendanceSessions) data.attendanceSessions = drop(data.attendanceSessions, LEGACY_SEED_IDS.attendanceSessions);
  if (data.accounts) data.accounts = drop(data.accounts, LEGACY_SEED_IDS.accounts);
  if (data.transactions) data.transactions = drop(data.transactions, LEGACY_SEED_IDS.transactions);
  if (data.contributions) data.contributions = drop(data.contributions, LEGACY_SEED_IDS.contributions);
  if (data.assets) data.assets = drop(data.assets, LEGACY_SEED_IDS.assets);
  if (data.assetIssues) data.assetIssues = drop(data.assetIssues, LEGACY_SEED_IDS.assetIssues);
  if (data.assetMaintenance) data.assetMaintenance = drop(data.assetMaintenance, LEGACY_SEED_IDS.assetMaintenance);
  if (data.eventAllocations) data.eventAllocations = drop(data.eventAllocations, LEGACY_SEED_IDS.eventAllocations);
  if (data.departments) data.departments = drop(data.departments, LEGACY_SEED_IDS.departments);
  if (data.departmentMembers) data.departmentMembers = drop(data.departmentMembers, LEGACY_SEED_IDS.departmentMembers);
  if (data.devProjects) data.devProjects = drop(data.devProjects, LEGACY_SEED_IDS.devProjects);
  if (data.progressReports) data.progressReports = drop(data.progressReports, LEGACY_SEED_IDS.progressReports);
  if (data.mezmurs) data.mezmurs = drop(data.mezmurs, LEGACY_SEED_IDS.mezmurs);
  if (data.practiceSchedules) data.practiceSchedules = drop(data.practiceSchedules, LEGACY_SEED_IDS.practiceSchedules);
  if (data.artsPrograms) data.artsPrograms = drop(data.artsPrograms, LEGACY_SEED_IDS.artsPrograms);
  if (data.events) data.events = drop(data.events, LEGACY_SEED_IDS.events);
  if (data.tasks) data.tasks = drop(data.tasks, LEGACY_SEED_IDS.tasks);
  if (data.announcements) data.announcements = drop(data.announcements, LEGACY_SEED_IDS.announcements);
  if (data.notifications) data.notifications = drop(data.notifications, LEGACY_SEED_IDS.notifications);
  if (data.auditLogs) data.auditLogs = drop(data.auditLogs, LEGACY_SEED_IDS.auditLogs);
}

/** Upgrades saved on-device data from older versions (v1 had a separate "admin" role). */
export function migrateDbData(persisted: unknown, version: number, tenantSlug: string | null = null): DbData {
  const data = (persisted ?? {}) as Partial<DbData>;
  data.historyMutations ??= [];
  data.scorePublications ??= [];
  if (version < 2) {
    const toManager = <T extends { role?: string }>(x: T): T => (x.role === "admin" ? { ...x, role: "manager" } : x);
    if (data.users) data.users = data.users.map(toManager);
    if (data.notifications) data.notifications = data.notifications.map(toManager);
    if (data.announcements) {
      data.announcements = data.announcements.map((a) =>
        a.targetType === "role" && a.targetIds.includes("admin")
          ? { ...a, targetIds: [...new Set(a.targetIds.map((id) => (id === "admin" ? "manager" : id)))] }
          : a,
      );
    }
  }
  if (version < 3) upgradeSchoolDomain(data);
  if (version < 4 && tenantSlug && !isDemoTenant(tenantSlug)) {
    stripBajaSeedFromTenant(data);
  }
  const tenantId = tenantSlug ? useTenant.getState().getSchool(tenantSlug)?.id ?? `school-${tenantSlug}` : DEFAULT_TENANT_ID;
  if (tenantSlug && data.students) {
    data.students = data.students.map((student) => ({
      ...student,
      tenantId: student.tenantId ?? tenantId,
      schoolSlug: student.schoolSlug ?? tenantSlug,
    }));
  }
  if (version < 5) upgradeOrganization(data, tenantId);
  // v6 adds per-school Phase 2 samples only where those lists are missing or empty.
  if (version < 6) activatePhase2Samples(data, tenantId);
  if (version < 7) seedPhase3(data, tenantId);
  if (version < 8) data.attendanceSessions = data.attendanceSessions?.map(session => {
    const role = data.users?.find(u => u.id === session.recordedBy)?.role;
    const source = attendanceSource({ ...session, ...(role ? { recordedByRole: role } : {}) });
    return { ...session, source, ...(role ? { recordedByRole: role } : {}), records: session.records.map(r => ({ ...r, source })) };
  }) ?? [];
  if (version < 10 && tenantSlug && !isDemoTenant(tenantSlug)) stripGenericPhase3Samples(data, tenantId);
  const schoolSlug = tenantSlug ?? DEFAULT_TENANT_SLUG;
  data.announcements = (data.announcements ?? [])
    .filter((announcement) => (!announcement.tenant_id || announcement.tenant_id === tenantId) && (!announcement.schoolSlug || announcement.schoolSlug === schoolSlug))
    .map((announcement) => ({ ...announcement, tenant_id: announcement.tenant_id ?? tenantId, schoolSlug: announcement.schoolSlug ?? schoolSlug }));
  if (version < 9 && data.users) {
    data.users = data.users.map((u) => (u.tenantId ? u : { ...u, tenantId }));
  }
  seedMembershipModule(data, tenantId, isDemoTenant(tenantSlug));
  // v15 removes unlinked sample department heads; scores, finance, assets and teachers are untouched.
  if (version < 15) cleanOrphanDepartmentHeads(data, tenantId);
  if (version < 17 && tenantSlug) seedDemoDepartmentHeads(data, tenantId, tenantSlug);
  // v18 removes sample academic years that leaked into non-demo schools (unless already used).
  if (version < 18 && tenantSlug && !isDemoTenant(tenantSlug)) stripSeedAcademicYears(data);
  return data as DbData;
}

/** Reject stale sessions before applying any teacher or credential mutation. */
function schoolActor(state: DbState, operation?: DepartmentKey): User | undefined {
  const session = useAuth.getState();
  if (session.tenantSlug !== state.tenantSlug) return undefined;
  const actor = state.users.find((user) => user.id === session.userId && user.active);
  const tenant = { id: state.tenantId ?? DEFAULT_TENANT_ID, slug: state.tenantSlug ?? DEFAULT_TENANT_SLUG };
  if (!actor || !inTenant(actor, tenant)) return undefined;
  if (actor.role !== 'student' || !operation) return actor;
  const department = state.departments.find(d => d.tenant_id === tenant.id && departmentKey(d) === operation && d.active !== false);
  const student = state.students.find(s => s.id === actor.studentId && s.tenantId === tenant.id && s.status === 'active');
  if (!department || !student) return undefined;
  return departmentWorkspaceActor(actor, workspaceAssignments(state.leadershipAssignments, state.leadershipPositions, state.roleHolders), state.departments, tenant, todayIso(), department.id, state.leadershipPolicies);
}

function leadershipAccess(state: DbState, actor: User | undefined) {
  const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
  const holders = workspaceAssignments(state.leadershipAssignments, state.leadershipPositions, state.roleHolders);
  const active = permittedWorkspaceAssignments(holders, actor?.role === 'student' ? actor.studentId : undefined, tenantId, todayIso(), state.leadershipPolicies);
  return {
    holders,
    active,
    scope: leadershipScopeFor(actor, holders, state.departments, tenantId, todayIso(), state.leadershipPolicies),
  };
}

function leadershipAccountTarget(state: DbState, studentId: string) {
  const actor = schoolActor(state);
  const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
  const student = state.students.find((row) => row.id === studentId && row.tenantId === tenantId);
  const assignment = state.leadershipAssignments.find((row) =>
    row.studentId === studentId && row.tenant_id === tenantId && row.status === "active",
  );
  const account = state.users.find((row) =>
    row.studentId === studentId && inTenant(row, { id: tenantId, slug: state.tenantSlug ?? DEFAULT_TENANT_SLUG }),
  );
  if (!actor || !can(actor.role, "leadership.manage") || !student || !assignment) return null;
  return { student, account };
}

export const useDb = create<DbState>()(
  persist(
    (set, get) => {
      const audit = (module: string, action: string, entity: string, entityId: string, details: string) => {
        const actor = currentActor(get().users);
        const log: AuditLog = {
          id: uuid(),
          userId: actor.id,
          userName: actor.name,
          module,
          action,
          entity,
          entityId,
          details,
          ip: "196.188.0.1",
          createdAt: nowIso(),
        };
        set((s) => ({ auditLogs: [log, ...s.auditLogs] }));
      };
      const nextRef = () => `ግብ-${String(get().transactions.length + 1).padStart(4, "0")}`;
      const lockedYear = (kind: PeriodKind, yearId?: string, date?: string): boolean => {
        const state = get();
        if (!state.tenantId || !state.tenantSlug) return false;
        const ctx = { tenantId: state.tenantId, schoolSlug: state.tenantSlug, role: schoolActor(state)?.role };
        const data = historicalRawData(ctx, state.historyMutations, state);
        const year = yearId ? state.academicYears.find(y => y.id === yearId) : undefined;
        return year ? isPeriodLocked(data, ctx, kind, academicYearOf(year.startDate)) : date ? datePeriodLocked(data, ctx, kind, date) : false;
      };
      const financeDateError = (date: string): string | null => {
        const state = get();
        if (!state.tenantId || !state.tenantSlug || !schoolActor(state)) return t.history.errors.denied;
        const ctx = { tenantId: state.tenantId, schoolSlug: state.tenantSlug, role: schoolActor(state)?.role };
        const error = financialEntryError(historicalRawData(ctx, state.historyMutations, state), ctx, date);
        return error ? t.history.errors[error] : null;
      };
      const classLocked = (id: string | undefined) => lockedYear("academic", get().classes.find(c => c.id === id)?.academicYearId);
      const studentLocked = (id: string) => classLocked(get().students.find(s => s.id === id)?.classId);
      const blockVoid = (locked: boolean) => { if (locked) toast.error(t.history.errors.locked); return locked; };
      const announcementError = (announcement: Announcement): string | null => {
        const state = get();
        const actor = schoolActor(state);
        const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
        const schoolSlug = state.tenantSlug ?? DEFAULT_TENANT_SLUG;
        const canPublishAll = can(actor?.role, "announcements.create_all");
        const access = leadershipAccess(state, actor);
        const announcementAssignments = access.active.filter((holder) => assignmentPermissions(holder, state.departments).includes('communication.announcements.manage'));
        const canPublishDepartment = can(actor?.role, "announcements.create_department") || announcementAssignments.length > 0;
        const publishDepartmentIds = new Set([
          ...(can(actor?.role, "announcements.create_department") && actor?.departmentId ? [actor.departmentId] : []),
          ...announcementAssignments.map((holder) => holder.departmentId).filter((id): id is string => !!id),
        ]);
        if (!actor || (!canPublishAll && !canPublishDepartment)) return t.toast.noPermission;
        if (announcement.tenant_id !== tenantId || announcement.schoolSlug !== schoolSlug || !announcement.id || !announcement.title.trim() || !announcement.body.trim() || !Array.isArray(announcement.targetIds)) return t.workspace.invalid;
        if (announcement.targetIds.some((id) => !id) || new Set(announcement.targetIds).size !== announcement.targetIds.length) return t.workspace.invalid;
        if (!canPublishAll && announcement.targetType === "all") return t.toast.noPermission;
        const isScopedUser = (candidate: User) => candidate.active && (state.tenantSlug ? candidate.tenantId === tenantId && (!candidate.schoolSlug || candidate.schoolSlug === schoolSlug) : (!candidate.tenantId || candidate.tenantId === tenantId));
        const scopedUsers = state.users.filter(isScopedUser);
        const scopedStudents = state.students.filter((student) => student.status === "active" && (state.tenantSlug ? student.tenantId === tenantId && (!student.schoolSlug || student.schoolSlug === schoolSlug) : (!student.tenantId || student.tenantId === tenantId)));
        const scopedDepartments = state.departments.filter((department) => state.tenantSlug ? department.tenant_id === tenantId : (!department.tenant_id || department.tenant_id === tenantId));
        if (announcement.targetType === "all" && announcement.targetIds.length) return t.workspace.invalid;
        if (announcement.targetType === "role" && (!announcement.targetIds.length || announcement.targetIds.some((role) => !scopedUsers.some((candidate) => candidate.role === role)))) return t.workspace.invalid;
        if (announcement.targetType === "class" && (!announcement.targetIds.length || announcement.targetIds.some((id) => !state.classes.some((row) => row.id === id)))) return t.workspace.invalid;
        if (announcement.targetType === "department" && (!announcement.targetIds.length || announcement.targetIds.some((id) => !scopedDepartments.some((row) => row.id === id)))) return t.workspace.invalid;
        if (announcement.targetType === "user" && (!announcement.targetIds.length || announcement.targetIds.some((id) => !scopedUsers.some((candidate) => candidate.id === id) && !scopedStudents.some((student) => student.id === id)))) return t.workspace.invalid;
        if (!canPublishAll && announcement.targetType === "department" && (!announcement.targetIds.length || announcement.targetIds.some((id) => !publishDepartmentIds.has(id)))) return t.toast.noPermission;
        return null;
      };
      const saveAnnouncementRecord = (announcement: Announcement): Result<Announcement> => {
        const error = announcementError(announcement);
        if (error) return fail(error);
        const state = get();
        const actor = schoolActor(state);
        if (!actor) return fail(t.toast.noPermission);
        const existing = state.announcements.find((row) => row.id === announcement.id);
        if (existing) {
          if (existing.tenant_id !== announcement.tenant_id || existing.schoolSlug !== announcement.schoolSlug || existing.authorId !== actor.id) return fail(t.toast.noPermission);
          return ok(existing);
        }
        const saved: Announcement = { ...announcement, authorId: actor.id, authorName: actor.fullName, createdAt: announcement.createdAt || nowIso(), readBy: [...new Set([...(announcement.readBy ?? []), actor.id])] };
        set({ announcements: [saved, ...state.announcements] });
        audit("ማስታወቂያዎች", "መለጠፍ", "ማስታወቂያ", saved.id, saved.title);
        return ok(saved);
      };

      return {
        ...seedData(),
        tenantSlug: null,
        tenantId: null,
        activateTenant: (school, manager) => {
          const slug = school?.slug ?? null;
          const tid = school?.id ?? null;
          const nextKey = tenantDbKey(slug);
          if (get().tenantSlug === slug && get().tenantId === tid && activeDbKey === nextKey) {
            if (tid && get().users.some((u) => !u.tenantId)) {
              set((s) => ({ users: s.users.map((u) => (u.tenantId ? u : { ...u, tenantId: tid })) }));
            }
            if (manager && !get().users.some((u) => u.id === manager.id)) {
              set((s) => ({ users: [...s.users, { ...manager, ...(tid ? { tenantId: tid } : {}) }] }));
            }
            if (school) {
              const data = { users: get().users.map(u => ({ ...u })), students: [...get().students], academicYears: get().academicYears };
              ensureChairpersonStudent(data, { id: tid!, slug: school.slug });
              set({ users: data.users, students: data.students });
            }
            return;
          }
          activeDbKey = nextKey;
          activeDbSlug = slug;
          if (
            slug === DEFAULT_TENANT_SLUG &&
            typeof localStorage !== "undefined" &&
            localStorage.getItem(activeDbKey) === null
          ) {
            const legacyRaw = localStorage.getItem(LEGACY_DB_KEY);
            if (legacyRaw !== null) localStorage.setItem(activeDbKey, legacyRaw);
          }
          const saved = typeof localStorage !== "undefined" && localStorage.getItem(activeDbKey) !== null;
          if (saved) {
            // Synchronous for localStorage: replaces every record list with this school's saved copy.
            void useDb.persist.rehydrate();
            const prevSettings = get().settings;
            const unscopedUsers = tid !== null && get().users.some((u) => !u.tenantId);
            const needsBajaNameUpgrade =
              school &&
              isDemoTenant(school.slug) &&
              prevSettings.schoolName === "ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት";
            set({
              tenantSlug: slug,
              tenantId: tid,
              ...(unscopedUsers ? { users: get().users.map((u) => (u.tenantId ? u : { ...u, tenantId: tid })) } : {}),
              ...(needsBajaNameUpgrade ? { settings: { ...prevSettings, schoolName: school.schoolName } } : {}),
            });
          } else {
            set({ ...tenantSeedData(school, manager), tenantSlug: slug, tenantId: tid });
          }
          if (manager && !get().users.some((u) => u.id === manager.id)) {
            set((s) => ({ users: [...s.users, { ...manager, ...(tid ? { tenantId: tid } : {}) }] }));
          }
          if (school) {
            const data = { users: get().users.map(u => ({ ...u })), students: [...get().students], academicYears: get().academicYears };
            ensureChairpersonStudent(data, { id: tid!, slug: school.slug });
            set({ users: data.users, students: data.students });
          }
        },
        resetDemo: () => {
          const slug = get().tenantSlug;
          set(tenantSeedData(slug ? useTenant.getState().getSchool(slug) : null));
        },
        restoreReportDemo: () => {
          const state = get();
          const uid = useAuth.getState().userId;
          const mgr = uid ? usePlatform.getState().managers.find((m) => m.id === uid) : undefined;
          const actor = state.users.find((u) => u.id === uid) ?? (mgr ? managerToUser(mgr) : undefined);
          const school = state.tenantSlug ? useTenant.getState().getSchool(state.tenantSlug) : undefined;
          if (!school || school.id !== state.tenantId || !isDemoTenant(school.slug) || !actor?.active || actor.tenantId !== school.id || (actor.schoolSlug && actor.schoolSlug !== school.slug) || (actor.role !== 'manager' && actor.role !== 'school_manager')) return false;
          const patch = restoreReportSamples(state, tenantSeedData(school), school.slug);
          set(patch);
          return true;
        },
        logAudit: audit,
        savePhase3: (record) => {
          const state=get();
          const actor=schoolActor(state, moduleForRecord(record.kind));
          const tenantId=state.tenantId ?? DEFAULT_TENANT_ID;
          const error=phase3Error(record,state.phase3Records,tenantId,actor,state.students,state.users,state.roleHolders);
          if(error) return fail(error);
          if(record.kind==='practice' && record.targetIds.some(id=>!state.classes.some(c=>c.id===id))) return fail(t.phase3.invalid);
          if(record.kind==='message') {
            const targets=record.targetType==='class'?state.classes:record.targetType==='division'?state.divisions:record.targetType==='department'?state.departments:record.targetType==='user'?state.users.filter(u=>u.active&&(state.tenantSlug?u.tenantId===tenantId&&(!u.schoolSlug||u.schoolSlug===state.tenantSlug):(!u.tenantId||u.tenantId===tenantId))):[];
            if(record.targetIds.some(id=>!targets.some(target=>target.id===id))) return fail(t.phase3.invalid);
          }
          const previous=state.phase3Records.find(r=>r.id===record.id);
          if(previous?.updatedAt===record.updatedAt) return ok(previous);
          if(record.date&&lockedYear('academic',undefined,record.date)||previous?.date&&lockedYear('academic',undefined,previous.date)) return fail(t.history.errors.locked);
          const next=nextDocumentVersion(previous,{...record,title:record.title.trim(),authorId:previous?.authorId??actor?.id??'',authorName:previous?.authorName??actor?.fullName??'',createdAt:previous?.createdAt??record.createdAt});
          set({phase3Records:[next,...state.phase3Records.filter(r=>r.id!==record.id)]});
          audit(t.phase3[moduleForRecord(next.kind)],t.actions.save,next.kind,next.id,next.title);
          return ok(next);
        },
        markPhase3Read: (id) => {
          const state=get(); const uid=useAuth.getState().userId;
          const actor=schoolActor(state);
          const record=state.phase3Records.find(r=>r.id===id);
          const access=leadershipAccess(state,actor);
          if(!uid||!actor||!record||!['message','practice'].includes(record.kind)||record.tenant_id!==(state.tenantId??DEFAULT_TENANT_ID)||(record.kind==='message'&&!messagePublished(record,new Date().toISOString()))||(record.authorId!==uid&&!audienceIncludes(record,actor,state.students,access.holders,access.scope))) return fail(t.toast.noPermission);
          set({phase3Records:state.phase3Records.map(r=>r.id===id?{...r,readBy:[...new Set([...r.readBy,uid])]}:r)});
          return ok(undefined);
        },

        addUser: (u) => {
          const actor = schoolActor(get());
          if (actor && isSchoolManager(actor.role) && !STAFF_ROLES.includes(u.role)) {
            return fail(t.toast.noPermission);
          }
          if (get().users.some((x) => x.username.trim().toLowerCase() === u.username.trim().toLowerCase())) {
            return fail(t.errors.usernameTaken);
          }
          const tid = get().tenantId;
          const slug = get().tenantSlug;
          const user: User = { password: generateTempPassword(), mustChangePassword: true, ...u, username: u.username.trim().toLowerCase(), ...(tid ? { tenantId: tid } : {}), ...(slug ? { schoolSlug: slug } : {}), id: uuid(), failedLogins: 0, createdAt: todayIso() };
          set((s) => ({ users: [...s.users, user] }));
          audit("ተጠቃሚዎች", "መፍጠር", "ተጠቃሚ", user.id, `${user.fullName} (${t.roles[user.role]}) ተፈጠረ`);
          return ok(user);
        },
        updateUser: (id, rawPatch) => {
          const patch: Partial<User> = { ...rawPatch };
          if (patch.username !== undefined) patch.username = patch.username.trim().toLowerCase();
          if (patch.password !== undefined) patch.password = patch.password.trim();
          set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) }));
          const u = get().users.find((x) => x.id === id);
          if (u && (patch.password !== undefined || patch.username !== undefined)) usePlatform.getState().syncFromUser(u);
          audit("ተጠቃሚዎች", "ማሻሻል", "ተጠቃሚ", id, `${u?.fullName ?? ""} — ሚና/መረጃ ተሻሻለ`);
        },
        toggleUserActive: (id) => {
          set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, active: !u.active } : u)) }));
          const u = get().users.find((x) => x.id === id);
          audit("ተጠቃሚዎች", u?.active ? "ማንቃት" : "ማገድ", "ተጠቃሚ", id, u?.fullName ?? "");
        },
        setLeaderAccountActive: (studentId, active, reason) => {
          const state = get();
          const target = leadershipAccountTarget(state, studentId);
          if (!target || !target.account) return fail(t.toast.noPermission);
          const account = target.account;
          if (!reason.trim()) return fail(t.validation.invalid);
          if (account.active === active) return ok(undefined);
          set((current) => ({
            users: current.users.map((row) =>
              row.id === account.id && inTenant(row, {
                id: current.tenantId ?? DEFAULT_TENANT_ID,
                slug: current.tenantSlug ?? DEFAULT_TENANT_SLUG,
              }) ? { ...row, active } : row,
            ),
          }));
          audit("አመራር", active ? "መለያ ማንቃት" : "መለያ ማገድ", "የአመራር መለያ", account.id, `${target.student.fullName} — ${reason.trim()}`);
          return ok(undefined);
        },
        updateLeaderProfile: (studentId, profile) => {
          const state = get();
          const target = leadershipAccountTarget(state, studentId);
          const fullName = profile.fullName.trim();
          if (!target) return fail(t.toast.noPermission);
          if (!fullName) return fail(t.validation.invalid);
          const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
          const tenant = { id: tenantId, slug: state.tenantSlug ?? DEFAULT_TENANT_SLUG };
          if (
            target.student.fullName === fullName &&
            target.student.phone === profile.phone.trim() &&
            (!target.account || (
              target.account.fullName === fullName &&
              target.account.phone === profile.phone.trim() &&
              target.account.email === profile.email.trim()
            ))
          ) return ok(undefined);
          set((current) => ({
            students: current.students.map((row) =>
              row.id === studentId && row.tenantId === tenantId
                ? { ...row, fullName, phone: profile.phone.trim() }
                : row,
            ),
            users: current.users.map((row) =>
              row.studentId === studentId && inTenant(row, tenant)
                ? { ...row, fullName, phone: profile.phone.trim(), email: profile.email.trim() }
                : row,
            ),
          }));
          const account = get().users.find((row) => row.studentId === studentId && inTenant(row, tenant));
          if (account) usePlatform.getState().syncFromUser(account);
          audit("አመራር", "የአመራር መረጃ ማሻሻል", "ተማሪ", studentId, fullName);
          return ok(undefined);
        },
        resetLeaderPassword: (studentId, temporaryPassword) => {
          const state = get();
          const target = leadershipAccountTarget(state, studentId);
          if (!target || !target.account) return fail(t.toast.noPermission);
          const accountTarget = target.account;
          if (temporaryPassword.trim().length < 4) return fail(t.validation.invalid);
          if (accountTarget.password === temporaryPassword && target.student.password === temporaryPassword) return ok(undefined);
          const tenant = { id: state.tenantId ?? DEFAULT_TENANT_ID, slug: state.tenantSlug ?? DEFAULT_TENANT_SLUG };
          set((current) => ({
            users: current.users.map((row) =>
              row.id === accountTarget.id && inTenant(row, tenant)
                ? { ...row, password: temporaryPassword, failedLogins: 0, mustChangePassword: true }
                : row,
            ),
            students: current.students.map((row) =>
              row.id === studentId && row.tenantId === tenant.id
                ? { ...row, password: temporaryPassword }
                : row,
            ),
          }));
          const account = get().users.find((row) => row.id === accountTarget.id);
          if (account) usePlatform.getState().syncFromUser(account);
          audit("አመራር", "የይለፍ ቃል ዳግም ማስጀመር", "የአመራር መለያ", accountTarget.id, target.student.fullName);
          return ok(undefined);
        },
        setUserCredentials: (id, username, password) => {
          const s = get();
          const actor = schoolActor(s);
          if (!actor || !can(actor.role, "admin.users")) return fail(t.toast.noPermission);
          const target = s.users.find((u) => u.id === id);
          if (!target) return fail(t.errors.notFound);
          if (s.tenantSlug && !inTenant(target, { id: s.tenantId ?? DEFAULT_TENANT_ID, slug: s.tenantSlug })) return fail(t.toast.noPermission);
          const err = credentialError(s.users, id, username, password);
          if (err === "username_taken") return fail(t.errors.usernameTaken);
          if (err) return fail(t.errors.usernameInvalid);
          const pw = password.trim();
          const next: User = { ...target, username: username.trim().toLowerCase(), ...(pw ? { password: pw, mustChangePassword: true } : {}), active: target.credentialsPending ? true : target.active, failedLogins: 0 };
          delete next.credentialsPending;
          set((x) => ({ users: x.users.map((u) => (u.id === id ? next : u)) }));
          usePlatform.getState().syncFromUser(next);
          audit("ተጠቃሚዎች", "የመግቢያ መረጃ", "ተጠቃሚ", id, `${next.fullName} — የተጠቃሚ ስምና የይለፍ ቃል ተሰጠ`);
          return ok(undefined);
        },
        resetPassword: (id) => {
          const state = get();
          const target = state.users.find((user) => user.id === id);
          if (target?.role === "teacher") {
            const actor = schoolActor(state, "education");
            const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
            const externalTeacher = state.teachers.some(row => row.userId === id && row.tenant_id === tenantId && !row.studentId);
            const allowed = can(actor?.role, "admin.users") || (externalTeacher && canAssignTeachers(actor?.role));
            if (!allowed || (state.tenantSlug && !inTenant(target, { id: tenantId, slug: state.tenantSlug }))) return "";
          }
          const temp = generateTempPassword();
          set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, password: temp, failedLogins: 0, mustChangePassword: true } : u)) }));
          const linked = get().users.find((x) => x.id === id)?.studentId;
          if (linked) set((s) => ({ students: s.students.map((x) => (x.id === linked ? { ...x, password: temp } : x)) }));
          const u = get().users.find((x) => x.id === id);
          if (u) usePlatform.getState().syncFromUser(u);
          audit("ተጠቃሚዎች", "የይለፍ ቃል ማስጀመር", "ተጠቃሚ", id, `${u?.fullName ?? ""} — ጊዜያዊ የይለፍ ቃል ተሰጠ`);
          return temp;
        },
        setStudentActive: (id, active) => {
          if (blockVoid(studentLocked(id))) return;
          set((s) => ({
            students: s.students.map((x) => (x.id === id ? { ...x, status: active ? "active" : "inactive" } : x)),
            users: s.users.map((u) => (u.studentId === id ? { ...u, active } : u)),
          }));
          audit("ተማሪዎች", active ? "ማንቃት" : "ማገድ", "ተማሪ", id, get().students.find((x) => x.id === id)?.fullName ?? "");
        },
        bulkCreateStudentAccounts: (studentIds) => {
          const { users, students } = get();
          const created: User[] = [];
          for (const sid of studentIds) {
            if (users.some((u) => u.studentId === sid)) continue;
            const st = students.find((s) => s.id === sid);
            if (!st) continue;
            created.push({
              id: uuid(),
              username: studentUsername(st, users),
              fullName: st.fullName,
              email: "",
              phone: st.phone,
              role: "student",
              studentId: sid,
              active: true,
              failedLogins: 0,
              createdAt: todayIso(),
            });
          }
          set((s) => ({ users: [...s.users, ...created] }));
          audit("ተጠቃሚዎች", "በጅምላ መፍጠር", "ተጠቃሚ", "bulk", `${created.length} የተማሪ መለያዎች ተፈጠሩ`);
          return ok(created.length);
        },
        addAcademicYear: (y) => {
          const year: AcademicYear = { ...y, id: uuid(), status: "planned" };
          set((s) => ({ academicYears: [...s.academicYears, year] }));
          audit("የትምህርት ዘመን", "መፍጠር", "የትምህርት ዘመን", year.id, year.name);
        },
        activateAcademicYear: (id) => {
          if (blockVoid(lockedYear("academic", id))) return;
          set((s) => ({
            academicYears: s.academicYears.map((y) =>
              y.id === id ? { ...y, status: "active" } : y.status === "active" ? { ...y, status: "closed" } : y,
            ),
          }));
          audit("የትምህርት ዘመን", "ማንቃት", "የትምህርት ዘመን", id, get().academicYears.find((y) => y.id === id)?.name ?? "");
        },
        closeAcademicYear: (id) => {
          const y = get().academicYears.find((x) => x.id === id);
          if (!y) return fail(t.errors.notFound);
          if (get().tenantSlug && !lockedYear("academic", id)) return fail(t.history.errors.checks);
          if (y.status === "active") return fail(t.errors.yearActive);
          set((s) => ({ academicYears: s.academicYears.map((x) => (x.id === id ? { ...x, status: "closed" } : x)) }));
          audit("የትምህርት ዘመን", "መዝጋት", "የትምህርት ዘመን", id, y.name);
          return ok(undefined);
        },
        updateAcademicYear: (id, patch) => {
          if (blockVoid(lockedYear("academic", id) || !!patch.startDate && lockedYear("academic", undefined, patch.startDate))) return;
          set((s) => ({ academicYears: s.academicYears.map((y) => (y.id === id ? { ...y, ...patch } : y)) }));
          audit("የትምህርት ዘመን", "ማሻሻል", "የትምህርት ዘመን", id, get().academicYears.find((y) => y.id === id)?.name ?? "");
        },
        updateSettings: (patch) => {
          set((s) => ({ settings: { ...s.settings, ...patch } }));
          audit("ቅንብሮች", "ማሻሻል", "ቅንብር", Object.keys(patch).join(","), "የሥርዓት ቅንብሮች ተሻሻሉ");
        },
        runBackup: () => {
          set((s) => ({ settings: { ...s.settings, backupStatus: "ok", lastBackupAt: nowIso() } }));
          audit("ምትኬ", "ምትኬ መውሰድ", "ሥርዓት", "backup", "በእጅ የተወሰደ ምትኬ ተጠናቋል");
        },

        registerStudent: (input, opts) => {
          const s = get();
          const classYearId = s.classes.find(c => c.id === input.classId)?.academicYearId;
          if (studentYearLocked(s, classYearId)) return fail(t.history.errors.locked);
          const withAccount = opts?.withAccount ?? true;
          const activeYear = s.academicYears.find((y) => y.id === classYearId);
          const code = nextStudentCode(s.students);
          const studentId = uuid();
          const personId = uuid();
          const nameParts = input.fullName.trim().split(/\s+/).filter(Boolean);
          const nameFields = {
            firstName: input.firstName ?? nameParts[0] ?? "",
            middleName: input.middleName ?? (nameParts.length > 2 ? nameParts.slice(1, -1).join(" ") : ""),
            lastName: input.lastName ?? (nameParts.length > 1 ? nameParts[nameParts.length - 1] ?? "" : ""),
          };
          const fullName = input.fullName.trim() || [nameFields.firstName, nameFields.middleName, nameFields.lastName].filter(Boolean).join(" ");
          const taken = takenUsernames(s.students, s.users);
          const wanted = input.username ? normalizeUsername(input.username) : "";
          if (wanted && !isValidUsername(wanted)) return fail(t.errors.usernameInvalid);
          if (wanted && taken.some((u) => normalizeUsername(u) === wanted)) return fail(t.errors.usernameTaken);
          const tid = s.tenantId;
          const slug = s.tenantSlug;
          const scope = { ...(tid ? { tenantId: tid } : {}), ...(slug ? { schoolSlug: slug } : {}) };
          const password = generateTempPassword();
          if (!withAccount) {
            const { username: _u, password: _p, ...rest } = input;
            const member: Student = {
              ...rest,
              fullName,
              ...nameFields,
              ...classOrganization(s.classes.find(c => c.id === input.classId)),
              id: studentId,
              personId,
              code,
              ...scope,
              status: "active",
              joinDate: input.joinDate ?? todayIso(),
              enrollments: activeYear ? [{ academicYearId: activeYear.id, classId: input.classId, ...classOrganization(s.classes.find(c => c.id === input.classId)), status: "enrolled" }] : [],
            };
            const enrollment: MembershipEnrollment | undefined = activeYear ? {
              id: uuid(),
              tenant_id: tid ?? DEFAULT_TENANT_ID,
              studentId: member.id,
              academicYearId: activeYear.id,
              classId: input.classId,
              enrollmentDate: member.joinDate,
              status: "active",
              ...(member.division_id ? { divisionId: member.division_id } : {}),
              ...(member.level_id ? { levelId: member.level_id } : {}),
            } : undefined;
            const event: MembershipEvent = {
              id: uuid(), tenant_id: tid ?? DEFAULT_TENANT_ID, studentId: member.id,
              type: "registered", date: member.joinDate, reason: "",
            };
            set((st) => ({
              students: [...st.students, member],
              membershipEnrollments: enrollment ? [...st.membershipEnrollments, enrollment] : st.membershipEnrollments,
              membershipEvents: [...st.membershipEvents, event],
            }));
            audit("አባላት", "መመዝገብ", "ተማሪ", member.id, `${member.fullName} ያለ መግቢያ መለያ ተመዘገበ`);
            return ok(member);
          }
          const student: Student = {
            ...input,
            fullName,
            ...nameFields,
            ...classOrganization(s.classes.find(c => c.id === input.classId)),
            id: studentId,
            personId,
            code,
            username: wanted || uniqueUsername(baseStudentUsername(code), taken),
            password,
            ...scope,
            status: "active",
            joinDate: input.joinDate ?? todayIso(),
            enrollments: activeYear ? [{ academicYearId: activeYear.id, classId: input.classId, ...classOrganization(s.classes.find(c => c.id === input.classId)), status: "enrolled" }] : [],
          };
          const account: User = {
            id: uuid(),
            username: student.username ?? code,
            fullName: student.fullName,
            email: "",
            phone: student.phone,
            role: "student",
            studentId: student.id,
            active: true,
            failedLogins: 0,
            password,
            ...scope,
            createdAt: todayIso(),
          };
          const enrollment: MembershipEnrollment | undefined = activeYear ? {
            id: uuid(),
            tenant_id: tid ?? DEFAULT_TENANT_ID,
            studentId: student.id,
            academicYearId: activeYear.id,
            classId: input.classId,
            enrollmentDate: student.joinDate,
            status: "active",
            ...(student.division_id ? { divisionId: student.division_id } : {}),
            ...(student.level_id ? { levelId: student.level_id } : {}),
          } : undefined;
          const event: MembershipEvent = {
            id: uuid(), tenant_id: tid ?? DEFAULT_TENANT_ID, studentId: student.id,
            type: "registered", date: student.joinDate, reason: "",
          };
          set((st) => ({
            students: [...st.students, student],
            users: [...st.users, account],
            membershipEnrollments: enrollment ? [...st.membershipEnrollments, enrollment] : st.membershipEnrollments,
            membershipEvents: [...st.membershipEvents, event],
          }));
          audit("ተማሪዎች", "መመዝገብ", "ተማሪ", student.id, `${student.fullName} ተመዘገበ`);
          return ok(student);
        },
        updateStudent: (id, patch, academicYearId) => {
          const state = get();
          const existing = state.students.find(st => st.id === id);
          const sourceYear = academicYearId ?? state.classes.find(c => c.id === existing?.classId)?.academicYearId ?? state.classes.find(c => c.id === patch.classId)?.academicYearId;
          if (blockVoid(studentYearLocked(state, sourceYear) || classLocked(patch.classId) || !!patch.enrollments && patch.enrollments.some(e => {
            const prior = existing?.enrollments.find(p => p.academicYearId === e.academicYearId);
            return JSON.stringify(prior) !== JSON.stringify(e) && studentYearLocked(state, e.academicYearId);
          }))) return;
          const username = patch.username ? normalizeUsername(patch.username) : undefined;
          set((s) => {
            const existing = s.students.find((student) => student.id === id);
            const statusChanged = !!existing && !!patch.status && existing.status !== patch.status;
            const event: MembershipEvent | undefined = statusChanged && patch.status ? {
              id: uuid(),
              tenant_id: s.tenantId ?? DEFAULT_TENANT_ID,
              studentId: id,
              type: "status_changed",
              date: todayIso(),
              reason: "",
              changedBy: currentActor(s.users).id,
              previousStatus: existing.status,
              newStatus: patch.status,
            } : undefined;
            return {
              students: s.students.map((x) => (x.id === id ? { ...x, ...patch, ...classOrganization(s.classes.find(c => c.id === (patch.classId ?? x.classId))), ...(username ? { username } : {}) } : x)),
              users: s.users.map((u) =>
                u.studentId === id
                  ? { ...u, ...(username ? { username } : {}), ...(patch.status ? { active: patch.status === "active" } : {}) }
                  : u,
              ),
              ...(event ? { membershipEvents: [...s.membershipEvents, event] } : {}),
            };
          });
          audit("ተማሪዎች", "ማሻሻል", "ተማሪ", id, get().students.find((x) => x.id === id)?.fullName ?? "");
        },
        createStudentLogin: (studentId, username) => {
          const s = get();
          const st = s.students.find((x) => x.id === studentId);
          if (!st) return fail(t.errors.notFound);
          if (s.users.some((u) => u.studentId === studentId)) return fail(t.errors.usernameTaken);
          const taken = takenUsernames(s.students.filter((x) => x.id !== studentId), s.users);
          const wanted = username ? normalizeUsername(username) : "";
          if (wanted && !isValidUsername(wanted)) return fail(t.errors.usernameInvalid);
          if (wanted && taken.some((u) => normalizeUsername(u) === wanted)) return fail(t.errors.usernameTaken);
          const finalName = wanted || uniqueUsername(baseStudentUsername(st.code), taken);
          const password = generateTempPassword();
          const scope = { ...(s.tenantId ? { tenantId: s.tenantId } : {}), ...(s.tenantSlug ? { schoolSlug: s.tenantSlug } : {}) };
          const account: User = {
            id: uuid(), username: finalName, fullName: st.fullName, email: "", phone: st.phone, role: "student",
            studentId, active: st.status === "active", failedLogins: 0, password, ...scope, createdAt: todayIso(),
          };
          set((x) => ({
            students: x.students.map((m) => (m.id === studentId ? { ...m, username: finalName, password } : m)),
            users: [...x.users, account],
          }));
          audit("አባላት", "መለያ መፍጠር", "ተጠቃሚ", account.id, `${st.fullName} የመግቢያ መለያ ተፈጠረለት`);
          return ok({ username: finalName, password });
        },
        setStudentStatus: (id, status) => {
          if (blockVoid(studentLocked(id))) return;
          set((s) => {
            const student = s.students.find((row) => row.id === id);
            const changed = !!student && student.status !== status;
            const actor = currentActor(s.users);
            const event: MembershipEvent | undefined = changed ? {
              id: uuid(),
              tenant_id: s.tenantId ?? DEFAULT_TENANT_ID,
              studentId: id,
              type: "status_changed",
              date: todayIso(),
              reason: "",
              changedBy: actor.id,
              previousStatus: student.status,
              newStatus: status,
            } : undefined;
            return {
              students: s.students.map((x) => (x.id === id ? { ...x, status } : x)),
              users: s.users.map((u) => (u.studentId === id ? { ...u, active: status === "active" } : u)),
              ...(event ? { membershipEvents: [...s.membershipEvents, event] } : {}),
            };
          });
          audit("አባላት", "ሁኔታ መቀየር", "ተማሪ", id, t.status[status as keyof typeof t.status] ?? status);
        },
        archiveStudentMember: (input) => {
          const state = get();
          if (studentLocked(input.studentId) || lockedYear("academic", undefined, input.date)) return fail(t.history.errors.locked);
          const actor = schoolActor(state, "membership");
          if (!actor || !can(actor.role, "membership.manage")) return fail(t.toast.noPermission);
          const replay = input.eventId && state.membershipEvents.find((event) => event.id === input.eventId && event.tenant_id === state.tenantId);
          if (replay) {
            return replay.studentId === input.studentId && replay.type === "archived" && replay.date === input.date && replay.reason === input.reason.trim()
              ? ok(undefined)
              : fail(membershipError("event_id_conflict"));
          }
          const result = archiveMember({
            tenantId: state.tenantId ?? DEFAULT_TENANT_ID,
            students: state.students,
            enrollments: state.membershipEnrollments,
            events: state.membershipEvents,
            assignments: state.leadershipAssignments,
            users: state.users,
          }, { ...input, eventId: input.eventId ?? uuid() });
          if (!result.ok) return fail(membershipError(result.error));
          const next = result.value;
          set({
            students: next.students,
            membershipEnrollments: next.enrollments,
            membershipEvents: next.events,
            leadershipAssignments: next.assignments,
            users: next.users,
          });
          audit(t.membershipLeadership.audit.membership, t.membershipLeadership.audit.archive, t.membershipLeadership.audit.student, input.studentId, input.reason);
          return ok(undefined);
        },
        saveStudentDocument: (input) => {
          const state = get();
          if (studentLocked(input.studentId)) return fail(t.history.errors.locked);
          const actor = schoolActor(state, "membership");
          const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
          if (!actor || !can(actor.role, "membership.manage")) return fail(t.toast.noPermission);
          const student = state.students.find((row) => row.id === input.studentId && row.tenantId === tenantId);
          if (!student || input.tenant_id !== tenantId || !input.id || !input.title.trim() || !input.documentType.trim() ||
              !input.fileName || !input.mimeType || input.fileSize <= 0 || !input.storageKey.startsWith(`ssms-student-document:${encodeURIComponent(tenantId)}:`)) {
            return fail(t.validation.invalid);
          }
          const existing = state.studentDocuments.find((row) => row.id === input.id && row.tenant_id === tenantId);
          if (existing) {
            return existing.studentId === input.studentId && existing.storageKey === input.storageKey
              ? ok(existing)
              : fail(membershipError("document_id_conflict"));
          }
          const document: StudentDocument = {
            ...input,
            tenant_id: tenantId,
            title: input.title.trim(),
            documentType: input.documentType.trim(),
            notes: input.notes.trim(),
            uploadedBy: actor.id,
            status: "active",
          };
          set((current) => ({ studentDocuments: [...current.studentDocuments, document] }));
          audit(t.membershipLeadership.audit.membership, t.membershipLeadership.audit.uploadDocument, t.membershipLeadership.audit.document, document.id, document.title);
          return ok(document);
        },
        archiveStudentDocument: (id) => {
          const state = get();
          const actor = schoolActor(state, "membership");
          const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
          if (!actor || !can(actor.role, "membership.manage")) return fail(t.toast.noPermission);
          const document = state.studentDocuments.find((row) => row.id === id && row.tenant_id === tenantId);
          if (!document) return fail(t.errors.notFound);
          if (studentLocked(document.studentId)) return fail(t.history.errors.locked);
          if (document.status === "archived") return ok(undefined);
          set((current) => ({
            studentDocuments: current.studentDocuments.map((row) =>
              row.id === id && row.tenant_id === tenantId ? { ...row, status: "archived" } : row,
            ),
          }));
          audit(t.membershipLeadership.audit.membership, t.membershipLeadership.audit.archiveDocument, t.membershipLeadership.audit.document, id, document.title);
          return ok(undefined);
        },
        setStudentDocumentSyncStatus: (id, syncStatus, serverDocumentId) => {
          const tenantId = get().tenantId ?? DEFAULT_TENANT_ID;
          set((current) => ({
            studentDocuments: current.studentDocuments.map((row) =>
              row.id === id && row.tenant_id === tenantId
                ? { ...row, syncStatus, ...(serverDocumentId ? { serverDocumentId } : {}) }
                : row,
            ),
          }));
        },
        reactivateStudentMember: (input) => {
          const state = get();
          if (lockedYear("academic", input.academicYearId, input.date)) return fail(t.history.errors.locked);
          const actor = schoolActor(state, "membership");
          if (!actor || !can(actor.role, "membership.manage")) return fail(t.toast.noPermission);
          const replay = input.eventId && state.membershipEvents.find((event) => event.id === input.eventId && event.tenant_id === state.tenantId);
          if (replay) {
            const enrollment = state.membershipEnrollments.find((row) => row.id === input.enrollmentId && row.tenant_id === state.tenantId);
            return replay.studentId === input.studentId && replay.type === "reactivated" && replay.date === input.date &&
              enrollment?.studentId === input.studentId && enrollment.academicYearId === input.academicYearId && enrollment.classId === input.classId
              ? ok(undefined)
              : fail(membershipError("event_id_conflict"));
          }
          if (!state.academicYears.some((year) => year.id === input.academicYearId && year.status === "active") || !state.classes.some((row) => row.id === input.classId)) return fail(t.validation.invalid);
          const result = reactivateMember({
            tenantId: state.tenantId ?? DEFAULT_TENANT_ID,
            students: state.students,
            enrollments: state.membershipEnrollments,
            events: state.membershipEvents,
            assignments: state.leadershipAssignments,
            users: state.users,
          }, { ...input, eventId: input.eventId ?? uuid(), enrollmentId: input.enrollmentId ?? uuid() });
          if (!result.ok) return fail(membershipError(result.error));
          const next = result.value;
          const enrollment = next.enrollments[next.enrollments.length - 1];
          set({
            students: next.students.map((student) => student.id === input.studentId && enrollment
              ? {
                  ...student,
                  ...classOrganization(state.classes.find((row) => row.id === input.classId)),
                  enrollments: [
                    ...student.enrollments,
                    {
                      academicYearId: enrollment.academicYearId,
                      classId: enrollment.classId,
                      status: "enrolled",
                      ...(enrollment.divisionId ? { division_id: enrollment.divisionId } : {}),
                      ...(enrollment.levelId ? { level_id: enrollment.levelId } : {}),
                    },
                  ],
                }
              : student),
            membershipEnrollments: next.enrollments,
            membershipEvents: next.events,
            users: next.users,
          });
          audit(t.membershipLeadership.audit.membership, t.membershipLeadership.audit.reactivate, t.membershipLeadership.audit.student, input.studentId, input.reason ?? "");
          return ok(undefined);
        },
        saveLeadershipPosition: (input) => {
          const state = get();
          const actor = schoolActor(state);
          const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
          if (!actor || !can(actor.role, "leadership.manage")) return fail(t.toast.noPermission);
          if (!input.name.trim() || !state.departments.some((department) => department.id === input.departmentId && (!state.tenantSlug || department.tenant_id === tenantId))) return fail(t.validation.invalid);
          const existing = state.leadershipPositions.find((position) => position.id === input.id && position.tenant_id === tenantId);
          const row: LeadershipPosition = { ...input, name: input.name.trim(), tenant_id: tenantId };
          set((current) => ({
            leadershipPositions: existing
              ? current.leadershipPositions.map((position) => position.id === row.id ? row : position)
              : [...current.leadershipPositions, row],
          }));
          audit(t.membershipLeadership.audit.leadership, t.membershipLeadership.audit.savePosition, t.membershipLeadership.audit.position, row.id, row.name);
          return ok(row);
        },
        saveLeadershipPolicy: (input) => {
          const state = get();
          const actor = schoolActor(state);
          const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
          if (!actor || !can(actor.role, "leadership.manage")) return fail(t.toast.noPermission);
          if (!Number.isInteger(input.maxActiveAssignments) || input.maxActiveAssignments < 1) return fail(t.validation.invalid);
          const existing = state.leadershipPolicies.find((policy) => policy.id === input.id && policy.tenant_id === tenantId);
          const row: LeadershipPolicy = { ...input, tenant_id: tenantId };
          set((current) => ({
            leadershipPolicies: existing
              ? current.leadershipPolicies.map((policy) => policy.id === row.id ? row : policy)
              : [...current.leadershipPolicies.filter((policy) => policy.tenant_id !== tenantId), row],
          }));
          audit(t.membershipLeadership.audit.leadership, t.membershipLeadership.audit.savePolicy, t.membershipLeadership.audit.policy, row.id, t.membershipLeadership.audit.policyUpdated);
          return ok(row);
        },
        assignStudentLeader: (input) => {
          const state = get();
          if (lockedYear("academic", undefined, input.startDate)) return fail(t.history.errors.locked);
          const actor = schoolActor(state);
          if (!actor || !can(actor.role, "leadership.manage")) return fail(t.toast.noPermission);
          if (!state.departments.some(d => d.id === input.departmentId && d.tenant_id === state.tenantId && d.active !== false)) return fail(t.validation.invalid);
          const existing = state.leadershipAssignments.find((row) => row.id === input.id && row.tenant_id === state.tenantId);
          if (existing) {
            return existing.studentId === input.studentId && existing.positionId === input.positionId
              ? ok(existing)
              : fail(membershipError("assignment_id_conflict"));
          }
          const result = assignLeader({
            tenantId: state.tenantId ?? DEFAULT_TENANT_ID,
            students: state.students,
            enrollments: state.membershipEnrollments,
            positions: state.leadershipPositions,
            policies: state.leadershipPolicies,
            assignments: state.leadershipAssignments,
          }, input);
          if (!result.ok) return fail(leadershipError(result.error));
          const assignment = result.value.find((row) => row.id === input.id);
          if (!assignment) return fail(t.validation.invalid);
          set({ leadershipAssignments: result.value });
          audit(t.membershipLeadership.audit.leadership, t.membershipLeadership.audit.assign, t.membershipLeadership.audit.position, assignment.id, assignment.positionId);
          return ok(assignment);
        },
        transferStudentLeader: (assignmentId, input) => {
          const state = get();
          if (lockedYear("academic", undefined, input.transferDate)) return fail(t.history.errors.locked);
          const actor = schoolActor(state);
          if (!actor || !can(actor.role, "leadership.manage")) return fail(t.toast.noPermission);
          if (!state.departments.some(d => d.id === input.departmentId && d.tenant_id === state.tenantId && d.active !== false)) return fail(t.validation.invalid);
          const existing = state.leadershipAssignments.find((row) => row.id === input.id && row.tenant_id === state.tenantId);
          if (existing) {
            const prior = state.leadershipAssignments.find((row) => row.id === assignmentId && row.tenant_id === state.tenantId);
            return prior?.transferredToId === input.id ? ok(existing) : fail(membershipError("assignment_id_conflict"));
          }
          const result = transferLeadershipAssignment({
            tenantId: state.tenantId ?? DEFAULT_TENANT_ID,
            students: state.students,
            enrollments: state.membershipEnrollments,
            positions: state.leadershipPositions,
            policies: state.leadershipPolicies,
            assignments: state.leadershipAssignments,
          }, assignmentId, input);
          if (!result.ok) return fail(leadershipError(result.error));
          const assignment = result.value.find((row) => row.id === input.id);
          if (!assignment) return fail(t.validation.invalid);
          set({ leadershipAssignments: result.value });
          audit(t.membershipLeadership.audit.leadership, t.membershipLeadership.audit.transfer, t.membershipLeadership.audit.position, assignmentId, assignment.positionId);
          return ok(assignment);
        },
        endStudentLeadership: (assignmentId, input) => {
          const state = get();
          if (lockedYear("academic", undefined, input.endDate)) return fail(t.history.errors.locked);
          const actor = schoolActor(state);
          if (!actor || !can(actor.role, "leadership.manage")) return fail(t.toast.noPermission);
          const ended = state.leadershipAssignments.find((row) => row.id === assignmentId && row.tenant_id === state.tenantId);
          if (ended && ended.status === input.status && ended.endDate === input.endDate && ended.reason === input.reason.trim()) return ok(undefined);
          const result = endLeadershipAssignment({
            tenantId: state.tenantId ?? DEFAULT_TENANT_ID,
            students: state.students,
            enrollments: state.membershipEnrollments,
            positions: state.leadershipPositions,
            policies: state.leadershipPolicies,
            assignments: state.leadershipAssignments,
          }, assignmentId, input);
          if (!result.ok) return fail(leadershipError(result.error));
          set({ leadershipAssignments: result.value });
          audit(t.membershipLeadership.audit.leadership, t.membershipLeadership.audit.endAssignment, t.membershipLeadership.audit.position, assignmentId, input.reason);
          return ok(undefined);
        },
        saveTeacher: (input, opts) => {
          const s = get();
          const tid = s.tenantId ?? DEFAULT_TENANT_ID;
          if (!canAssignTeachers(schoolActor(s, "education")?.role)) return fail(t.toast.noPermission);
          if (!input.fullName.trim()) return fail(t.validation.required);
          const replay = input.clientUuid && !input.id ? s.teachers.find(x => x.clientUuid === input.clientUuid && x.tenant_id === tid) : undefined;
          if (replay) return ok(replay);
          const existing = input.id ? s.teachers.find((x) => x.id === input.id) : undefined;
          if (input.id && (!existing || existing.tenant_id !== tid)) return fail(t.errors.notFound);
          if ([...input.classIds, ...(existing?.classIds ?? [])].some(classLocked)) return fail(t.history.errors.locked);
          if (!input.classIds.every((id) => s.classes.some((c) => c.id === id)) || !(input.levelKeys ?? []).every((key) => s.classes.some((c) => input.classIds.includes(c.id) && c.sublevels?.some((level) => `${c.id}:${level.id}` === key)))) return fail(t.validation.invalid);
          if (existing && ((input.userId && input.userId !== existing.userId) || (input.studentId && input.studentId !== existing.studentId))) return fail(t.toast.noPermission);
          const studentId = existing?.studentId ?? input.studentId;
          const identity = studentId ? studentTeacherIdentity(studentId, s.students, s.users, s.teachers, { id: tid, slug: s.tenantSlug ?? DEFAULT_TENANT_SLUG }, existing?.id) : undefined;
          if (identity && !identity.ok) return fail(t.phase2.education.registrationErrors[identity.error]);
          if (studentId && studentTeachingAppointmentBlocked(studentId, input, existing, s, tid, todayIso())) return fail(t.phase2.education.registrationErrors.multipleAppointments);
          const linkedId = identity?.ok ? identity.user.id : existing?.userId ?? input.userId;
          const linked = linkedId ? s.users.find(u => u.id === linkedId && inTenant(u, { id: tid, slug: s.tenantSlug ?? DEFAULT_TENANT_SLUG })) : undefined;
          if (linkedId && (!linked || (identity?.ok ? linked.role !== 'student' : linked.role !== 'teacher') || s.teachers.some(row => row.id !== existing?.id && row.userId === linkedId))) return fail(t.toast.noPermission);
          const taken = new Set(s.teachers.map((x) => x.code));
          let n = s.teachers.length + 1;
          while (taken.has(`መም-${String(n).padStart(3, "0")}`)) n++;
          const protectedStudentProfile = existing?.studentId ? {
            fullName: existing.fullName, phone: existing.phone, gender: existing.gender, joinDate: existing.joinDate,
          } : {};
          const teacher: Teacher = { ...input, ...protectedStudentProfile, ...(linkedId ? { userId: linkedId } : {}), ...(studentId ? { studentId } : {}), id: existing?.id ?? uuid(), tenant_id: tid, code: existing?.code ?? `መም-${String(n).padStart(3, "0")}` };
          // External teachers receive one ready-to-use account; linked students retain their existing identity.
          let account: User | undefined;
          const resolvedName = !studentId && opts?.username !== undefined
            ? resolveExternalTeacherUsername(opts.username, teacher.code, s.users, { id: tid, slug: s.tenantSlug ?? DEFAULT_TENANT_SLUG }, linked?.id)
            : undefined;
          if (resolvedName && !resolvedName.ok) return fail(t.errors[resolvedName.error]);
          const wantedName = resolvedName?.ok ? resolvedName.username : "";
          if (!existing && !teacher.userId && !studentId) {
            account = {
              id: uuid(), username: wantedName || externalTeacherUsername(teacher.code, s.users, tid), password: generateTempPassword(), mustChangePassword: true,
              fullName: teacher.fullName.trim(), email: "", phone: teacher.phone, role: "teacher", active: teacher.status === "active",
              teacherOnly: true, failedLogins: 0, classIds: [...teacher.classIds], tenantId: tid, ...(s.tenantSlug ? { schoolSlug: s.tenantSlug } : {}), createdAt: todayIso(),
            };
            teacher.userId = account.id;
          }
          set((x) => ({
            teachers: existing ? x.teachers.map((m) => (m.id === teacher.id ? teacher : m)) : [...x.teachers, teacher],
            users: account ? [...x.users, account] : x.users.map((u) => u.id === teacher.userId && u.role !== "student" ? { ...u, ...(wantedName ? { username: wantedName } : {}), fullName: teacher.fullName.trim(), phone: teacher.phone, classIds: [...teacher.classIds], active: teacher.status === "active" } : u),
            classes: x.classes.map((c) => !teacher.userId ? c : { ...c, teacherIds: [...c.teacherIds.filter((id) => id !== teacher.userId), ...(teacher.classIds.includes(c.id) ? [teacher.userId] : [])] }),
          }));
          audit("ትምህርትና ሥልጠና", existing ? "ማሻሻል" : "መመዝገብ", "መምህር", teacher.id, teacher.fullName);
          return ok(teacher);
        },
        saveSchedule: (input) => {
          const s = get();
          const previous = s.lessonSchedules.find(row => row.id === input.id);
          if (lockedYear("academic", input.academicYearId) || lockedYear("academic", previous?.academicYearId)) return fail(t.history.errors.locked);
          const tid = s.tenantId ?? DEFAULT_TENANT_ID;
          if (!canAssignTeachers(schoolActor(s, "education")?.role)) return fail(t.toast.noPermission);
          const teacher = s.teachers.find((row) => row.id === input.teacherId && row.tenant_id === tid && row.status === "active");
          const cls = s.classes.find((row) => row.id === input.classId && row.academicYearId === input.academicYearId);
          if (!teacher || !cls || !input.subject.trim() || !teacherCovers(teacher.classIds, teacher.levelKeys, input.classId, input.level_id) || (input.level_id && !cls.sublevels?.some((level) => level.id === input.level_id))) return fail(t.validation.invalid);
          if (input.id && !s.lessonSchedules.some((row) => row.id === input.id && row.tenant_id === tid)) return fail(t.errors.notFound);
          const draft: ScheduleDraft & typeof input = { ...input, tenant_id: tid };
          const conflict = findScheduleConflict(draft, s.lessonSchedules);
          if (conflict) return fail(conflict.error);
          const row: LessonSchedule = { ...input, id: input.id ?? uuid(), tenant_id: tid };
          set((x) => ({ lessonSchedules: input.id ? x.lessonSchedules.map((m) => (m.id === row.id ? row : m)) : [...x.lessonSchedules, row] }));
          audit("ትምህርትና ሥልጠና", "መርሐ ግብር", "ክፍለ ጊዜ", row.id, `${row.subject} ${row.start}–${row.end}`);
          return ok(row);
        },
        removeSchedule: (id) => {
          if (lockedYear("academic", get().lessonSchedules.find(row => row.id === id)?.academicYearId)) return fail(t.history.errors.locked);
          if (!canAssignTeachers(schoolActor(get(), "education")?.role)) return fail(t.toast.noPermission);
          if (!get().lessonSchedules.some((row) => row.id === id && row.tenant_id === (get().tenantId ?? DEFAULT_TENANT_ID))) return fail(t.errors.notFound);
          set((x) => ({ lessonSchedules: x.lessonSchedules.filter((m) => m.id !== id) }));
          return ok(undefined);
        },
        recordTeacherAttendance: (input) => {
          const s = get();
          if (lockedYear("academic", undefined, input.date)) return fail(t.history.errors.locked);
          if (!can(schoolActor(s, "education")?.role, "education.manage")) return fail(t.toast.noPermission);
          if (!s.teachers.some((x) => x.id === input.teacherId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return fail(t.validation.required);
          const tid = s.tenantId ?? DEFAULT_TENANT_ID;
          const same = (r: TeacherAttendance) => r.teacherId === input.teacherId && r.date === input.date && (r.scheduleId ?? "") === (input.scheduleId ?? "");
          const prev = s.teacherAttendance.find(same);
          const row: TeacherAttendance = { ...input, id: prev?.id ?? uuid(), tenant_id: tid };
          set((x) => ({ teacherAttendance: prev ? x.teacherAttendance.map((m) => (m.id === row.id ? row : m)) : [...x.teacherAttendance, row] }));
          return ok(undefined);
        },
        publishScores: (input) => {
          const s = get();
          if (lockedYear("academic", input.academicYearId)) return fail(t.history.errors.locked);
          const actor = schoolActor(s, "education");
          if (!actor || actor.role !== 'education_head' || input.publishedBy !== actor.id || input.tenant_id !== s.tenantId || input.schoolSlug !== s.tenantSlug) return fail(t.toast.noPermission);
          const existing = s.scorePublications.find(p => p.id === input.id);
          if (existing) return ok(existing);
          if (!input.id || !Number.isFinite(Date.parse(input.publishedAt)) || !s.academicYears.some(y => y.id === input.academicYearId && y.status === 'active')) return fail(t.validation.invalid);
          const results = prepareScoreResults(s, input);
          if (!results || JSON.stringify(results) !== JSON.stringify(input.results)) return fail(t.phase2.education.publishIncomplete);
          const row = structuredClone(input);
          set(x => ({ scorePublications: [...x.scorePublications, row] }));
          audit(t.phase2.education.title, t.phase2.education.publishScores, t.phase2.education.myScores, row.id, String(row.results.length));
          return ok(row);
        },
        saveAssessment: (input) => {
          const s = get();
          if (lockedYear("academic", input.academicYearId)) return fail(t.history.errors.locked);
          const actor = schoolActor(s);
          if (!validScore(input) || !input.subject.trim()) return fail(t.validation.required);
          if (!actor || !teacherCanEnterScore(actor, s.teachers, s.classes, s.students, s.lessonSchedules, input)) return fail(t.toast.noPermission);
          const tid = s.tenantId ?? DEFAULT_TENANT_ID;
          if (!s.academicYears.some((year) => year.id === input.academicYearId && year.status === "active")) return fail(t.validation.invalid);
          const student = s.students.find((row) => row.id === input.studentId);
          if (student && !inTenant(student, s.tenantSlug ? { id: tid, slug: s.tenantSlug } : null)) return fail(t.toast.noPermission);
          const prev = s.assessments.find((a) => a.studentId === input.studentId && a.classId === input.classId && a.academicYearId === input.academicYearId && a.subject.trim() === input.subject.trim());
          const row: Assessment = { ...input, subject: input.subject.trim(), id: prev?.id ?? uuid(), tenant_id: tid };
          set((x) => ({ assessments: prev ? x.assessments.map((m) => (m.id === row.id ? row : m)) : [...x.assessments, row] }));
          audit("ትምህርትና ሥልጠና", "ውጤት", "ውጤት", row.id, `${row.subject}: ${row.coursework}+${row.exam}`);
          return ok(row);
        },
        saveRoleHolder: (input) => {
          const s = get();
          if (!can(schoolActor(s)?.role, "leadership.manage")) return fail(t.toast.noPermission);
          if (!input.roleTitle.trim() || !s.students.some((x) => x.id === input.studentId) || input.meetingsAttended < 0 || input.meetingsAttended > input.meetingsHeld) return fail(t.validation.required);
          const tid = s.tenantId ?? DEFAULT_TENANT_ID;
          const row: RoleHolder = { ...input, id: input.id ?? uuid(), tenant_id: tid };
          set((x) => ({ roleHolders: input.id ? x.roleHolders.map((m) => (m.id === row.id ? row : m)) : [...x.roleHolders, row] }));
          audit("አባላት", "ኃላፊነት", "ኃላፊ", row.id, row.roleTitle);
          return ok(row);
        },
        importStudents: (rows) => {
          const state = get();
          if (!can(schoolActor(state, "membership")?.role, "students.import")) return fail(t.toast.noPermission);
          if (rows.some(r => studentYearLocked(state, state.classes.find(c => c.id === r.classId)?.academicYearId))) return fail(t.history.errors.locked);
          let count = 0;
          for (const r of rows) {
            const res = get().registerStudent(r);
            if (res.ok) count++;
          }
          audit("ተማሪዎች", "ማስመጣት", "ተማሪ", "bulk", `${count} ተማሪዎች ከፋይል ገቡ`);
          return ok(count);
        },
        promoteStudents: (toYearId, promotions, fromYearId) => {
          const state = get();
          if (!can(schoolActor(state, "membership")?.role, "students.promote")) return fail(t.toast.noPermission);
          const source = state.academicYears.find(y => y.id === fromYearId) ?? state.academicYears.find(y => y.status === "active");
          const target = state.academicYears.find(y => y.id === toYearId);
          if (studentYearLocked(state, source?.id) || studentYearLocked(state, toYearId)) return fail(t.history.errors.locked);
          if (!source || !target || target.startDate <= source.endDate || !promotions.length || new Set(promotions.map(p => p.studentId)).size !== promotions.length) return fail(t.students.invalid);
          for (const p of promotions) {
            const student = state.students.find(st => st.id === p.studentId && st.tenantId === state.tenantId && (!st.schoolSlug || st.schoolSlug === state.tenantSlug));
            if (!student || student.status !== "active" || !student.enrollments.some(e => e.academicYearId === source.id) || !["promoted", "repeated", "graduated"].includes(p.status)) return fail(t.students.invalid);
            if (student.enrollments.some(e => e.academicYearId === toYearId)) return fail(t.students.alreadyEnrolled);
            if (p.status !== "graduated" && !state.classes.some(c => c.id === p.toClassId && c.academicYearId === toYearId)) return fail(t.students.invalid);
          }
          const enrollments: MembershipEnrollment[] = promotions.filter(p => p.status !== "graduated").map(p => ({
            id: uuid(), tenant_id: state.tenantId!, studentId: p.studentId, academicYearId: toYearId, classId: p.toClassId, enrollmentDate: target.startDate, status: "active",
          }));
          set((s) => ({
            membershipEnrollments: [...s.membershipEnrollments, ...enrollments],
            students: s.students.map((st) => {
              const p = promotions.find(x => x.studentId === st.id);
              if (!p) return st;
              if (p.status === "graduated") return { ...st, status: "graduated" };
              return { ...st, classId: p.toClassId, ...classOrganization(s.classes.find(c => c.id === p.toClassId)),
                enrollments: [...st.enrollments, { academicYearId: toYearId, classId: p.toClassId, ...classOrganization(s.classes.find(c => c.id === p.toClassId)), status: "enrolled", fromAcademicYearId: source.id, progression: p.status }] };
            }),
          }));
          audit("ተማሪዎች", "ማሳለፍ", "ተማሪ", "bulk", `${promotions.length} ተማሪዎች ወደ ቀጣዩ ዘመን ተዛወሩ`);
          return ok(promotions.length);
        },
        addClass: (c) => {
          if (blockVoid(lockedYear("academic", c.academicYearId))) return;
          const cls: SchoolClass = { ...c, id: uuid() };
          if (!canSaveClass(get().classes, cls)) return;
          set((s) => ({ classes: [...s.classes, cls] }));
          audit("ክፍሎች", "መፍጠር", "ክፍል", cls.id, cls.name);
        },
        updateClass: (id, patch) => {
          if (blockVoid(classLocked(id) || lockedYear("academic", patch.academicYearId))) return;
          const current = get().classes.find(c => c.id === id);
          if (!current || !canSaveClass(get().classes, { ...current, ...patch })) return;
          set((s) => ({ classes: s.classes.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
          audit("ክፍሎች", "ማሻሻል", "ክፍል", id, get().classes.find((c) => c.id === id)?.name ?? "");
        },

        saveClass: (c) => {
          if (classLocked(c.id) || lockedYear("academic", c.academicYearId)) return fail(t.history.errors.locked);
          const actor = schoolActor(get());
          if (!actor || !canManageClasses(actor.role)) return fail(t.toast.noPermission);
          const previous = get().classes.find((row) => row.id === c.id);
          if (!canAssignTeachers(actor.role) && JSON.stringify([...c.teacherIds].sort()) !== JSON.stringify([...(previous?.teacherIds ?? [])].sort())) return fail(t.toast.noPermission);
          if (!canAssignTeachers(actor.role) && c.schedule.trim() !== (previous?.schedule ?? "").trim()) return fail(t.toast.noPermission);
          if (!canSaveClass(get().classes, c)) return fail(t.students.invalid);
          const exists = get().classes.some(x => x.id === c.id);
          set((s) => ({ classes: exists ? s.classes.map(x => x.id === c.id ? { ...x, ...c } : x) : [...s.classes, c] }));
          audit("ክፍሎች", exists ? "ማሻሻል" : "መፍጠር", "ክፍል", c.id, c.name);
          return ok(null);
        },

        submitAttendance: (input) => {
          const s = get();
          if (classLocked(input.classId) || lockedYear("academic", input.academicYearId) || lockedYear("academic", undefined, input.date)) return fail(t.history.errors.locked);
          const identity = schoolActor(s, input.source === 'membership' ? 'membership' : undefined);
          const actor = input.source !== 'membership' && identity?.role === 'student'
            ? studentTeachingActor(identity, s.teachers, s.tenantId, s.tenantSlug) : identity;
          const source = input.source ?? (actor?.role === "membership_head" ? "membership" : "teacher");
          if (!actor || !can(actor.role, "attendance.record") || (source === "membership") !== (actor.role === "membership_head")) return fail(t.toast.noPermission);
          const cls = s.classes.find((c) => c.id === input.classId);
          const yearId = cls?.academicYearId ?? input.academicYearId;
          const year = s.academicYears.find(y => y.id === yearId && y.status === "active");
          const groupValid = !!cls || source === "membership" && (input.classId === "membership:all" || s.divisions.some(d => `division:${d.id}` === input.classId && d.tenant_id === (s.tenantId ?? DEFAULT_TENANT_ID) && d.active && !d.archived));
          if (!groupValid || !year || input.academicYearId !== year.id || input.date > todayIso() || input.date < year.startDate || input.date > year.endDate) return fail(t.validation.invalid);
          const slot = input.scheduleId ? attendanceScheduleOptions(s.lessonSchedules, input.classId, year.id, input.date, source).find((lesson) => lesson.id === input.scheduleId) : undefined;
          const manual = !input.scheduleId && !!input.day && SESSION_DAYS.includes(input.day) && !!input.time && validSessionTime(input.time);
          const sessionName = slot ? attendanceSessionName(slot, s.classes, source === "membership") : manual && input.day && input.time ? manualSessionName(input.day, input.time, t.phase2.education.days) : "";
          if ((!slot && !manual) || !sessionName || sessionName !== input.sessionName) return fail(t.validation.invalid);
          if (source === "teacher" && !cls?.teacherIds.includes(actor.id) && !actor.classIds?.includes(input.classId)) return fail(t.toast.noPermission);
          const roster = s.tenantId && s.tenantSlug ? attendanceRoster(s.students, s.classes, input.classId, year.id, source, { id: s.tenantId, slug: s.tenantSlug }) : [];
          if (!roster.length || input.records.length !== roster.length || new Set(input.records.map(r => r.studentId)).size !== roster.length || input.records.some(r => !roster.some(st => st.id === r.studentId) || !["present", "absent", "late"].includes(r.status))) return fail(t.validation.invalid);
          const key = { classId: input.classId, academicYearId: year.id, date: input.date, sessionName: input.sessionName, source };
          if (input.clientUuid && s.attendanceSessions.some((x) => x.clientUuid === input.clientUuid)) {
            const existing = s.attendanceSessions.find((x) => x.clientUuid === input.clientUuid);
            if (existing) return ok(existing); // idempotent replay
          }
          if (findSessionConflict(s.attendanceSessions, key)) return fail(t.errors.attendanceConflict);
          const session: AttendanceSession = {
            ...key,
            id: uuid(),
            recordedBy: actor.id,
            recordedByRole: actor.role,
            createdAt: nowIso(),
            ...(slot ? { scheduleId: slot.id, day: slot.day, time: slot.start } : input.day && input.time ? { day: input.day, time: input.time } : {}),
            ...(input.clientUuid ? { clientUuid: input.clientUuid } : {}),
            records: input.records.map(r => ({ ...r, source })),
          };
          set((st) => ({ attendanceSessions: [...st.attendanceSessions, session] }));
          audit(t.nav.attendance, t.actions.save, t.nav.attendance, session.id, `${cls?.name ?? t.organization.divisions} — ${input.sessionName}`);
          return ok(session);
        },
        correctAttendance: (sessionId, records, reason) => {
          const state = get();
          const session = state.attendanceSessions.find(x => x.id === sessionId);
          if (session && (lockedYear("academic", session.academicYearId) || lockedYear("academic", undefined, session.date))) return fail(t.history.errors.locked);
          const identity = schoolActor(state, session && attendanceSource(session) === 'membership' ? 'membership' : undefined);
          const actor = session && attendanceSource(session) === 'teacher' && identity?.role === 'student'
            ? studentTeachingActor(identity, state.teachers, state.tenantId, state.tenantSlug) : identity;
          if (!actor || !session || !reason.trim() || !can(actor.role, "attendance.record") || (attendanceSource(session) === "membership") !== (actor.role === "membership_head")) return fail(t.toast.noPermission);
          const cls = state.classes.find(c => c.id === session.classId);
          if (attendanceSource(session) === "teacher" && !cls?.teacherIds.includes(actor.id) && !actor.classIds?.includes(session.classId)) return fail(t.toast.noPermission);
          if (records.length !== session.records.length || new Set(records.map(r => r.studentId)).size !== records.length || records.some(r => !session.records.some(old => old.studentId === r.studentId) || !["present", "absent", "late"].includes(r.status))) return fail(t.validation.invalid);
          set((s) => ({
            attendanceSessions: s.attendanceSessions.map((x) => (x.id === sessionId ? { ...x, records: records.map(r => ({ ...r, source: attendanceSource(session) })) } : x)),
          }));
          audit("ክትትል", "ማስተካከል", "ክትትል", sessionId, reason);
          return ok(undefined);
        },

        addTransaction: (input) => {
          const periodError = financeDateError(input.date);
          if (periodError) return fail(periodError);
          if (!(input.amount > 0)) return fail(t.errors.amountInvalid);
          const { clientUuid: _c, ...rest } = input;
          const tx: Transaction = {
            ...rest,
            id: uuid(),
            ref: nextRef(),
            effect: effectForType(input.type),
            status: "Pending",
            createdBy: useAuth.getState().userId ?? "system",
            createdAt: nowIso(),
          };
          set((s) => ({ transactions: [tx, ...s.transactions] }));
          audit("ፋይናንስ", "መመዝገብ", "ግብይት", tx.id, `${tx.ref} — ${tx.description}`);
          const { settings } = get();
          if (tx.type === "Expense" && tx.amount > settings.expenseThreshold) {
            get().pushNotification({
              role: "manager",
              title: "ከገደብ በላይ ወጪ ተመዝግቧል",
              body: `${tx.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} ብር — ${tx.description}`,
              kind: "warning",
              link: "/finance",
            });
          }
          return ok(tx);
        },
        verifyTransaction: (id) => {
          const tx = get().transactions.find((x) => x.id === id);
          if (!tx) return fail(t.errors.notFound);
          if (lockedYear("financial", undefined, tx.date)) return fail(t.history.errors.locked);
          if (tx.status !== "Pending") return fail(t.errors.notPending);
          const by = useAuth.getState().userId ?? "system";
          set((s) => ({
            transactions: s.transactions.map((x) =>
              x.id === id ? { ...x, status: "Verified", verifiedBy: by, verifiedAt: nowIso() } : x,
            ),
            accounts: s.accounts.map((a) => (a.id === tx.accountId ? { ...a, storedBalance: a.storedBalance + tx.effect * tx.amount } : a)),
          }));
          audit("ፋይናንስ", "ማረጋገጥ", "ግብይት", id, `${tx.ref} ተረጋገጠ`);
          return ok(undefined);
        },
        rejectTransaction: (id, reason) => {
          const tx = get().transactions.find((x) => x.id === id);
          if (!tx) return fail(t.errors.notFound);
          if (lockedYear("financial", undefined, tx.date)) return fail(t.history.errors.locked);
          if (tx.status !== "Pending") return fail(t.errors.notPending);
          if (!reason.trim()) return fail(t.errors.reasonRequired);
          set((s) => ({
            transactions: s.transactions.map((x) => (x.id === id ? { ...x, status: "Rejected", rejectReason: reason } : x)),
          }));
          audit("ፋይናንስ", "ውድቅ ማድረግ", "ግብይት", id, `${tx.ref} — ${reason}`);
          return ok(undefined);
        },
        reverseTransaction: (id, reason) => {
          const original = get().transactions.find((x) => x.id === id);
          if (!original) return fail(t.errors.notFound);
          const periodError = financeDateError(original.date) ?? financeDateError(todayIso());
          if (periodError) return fail(periodError);
          const err = validateCorrection(original, "Reversal", reason);
          if (err) return fail(correctionMessage[err]);
          const by = useAuth.getState().userId ?? "system";
          const rev = buildReversal(original, reason, { id: uuid(), ref: nextRef(), createdBy: by, createdAt: nowIso(), date: todayIso() });
          set((s) => ({
            transactions: [rev, ...s.transactions.map((x) => (x.id === id ? { ...x, status: "Reversed" as const } : x))],
            accounts: s.accounts.map((a) => (a.id === rev.accountId ? { ...a, storedBalance: a.storedBalance + rev.effect * rev.amount } : a)),
          }));
          audit("ፋይናንስ", "መቀልበስ", "ግብይት", id, `${original.ref} ተቀለበሰ — ${reason}`);
          return ok(rev);
        },
        adjustTransaction: (id, input) => {
          const original = get().transactions.find((x) => x.id === id);
          if (!original) return fail(t.errors.notFound);
          const periodError = financeDateError(original.date) ?? financeDateError(todayIso());
          if (periodError) return fail(periodError);
          const err = validateCorrection(original, "Adjustment", input.reason, input.amount);
          if (err) return fail(correctionMessage[err]);
          const by = useAuth.getState().userId ?? "system";
          const adj: Transaction = {
            id: uuid(),
            ref: nextRef(),
            type: "Adjustment",
            effect: input.effect,
            accountId: original.accountId,
            ...(original.categoryId ? { categoryId: original.categoryId } : {}),
            amount: input.amount,
            date: todayIso(),
            description: original.description,
            paymentMethod: original.paymentMethod,
            status: "Verified",
            originalTransactionId: original.id,
            reason: input.reason,
            createdBy: by,
            createdAt: nowIso(),
            verifiedBy: by,
            verifiedAt: nowIso(),
          };
          set((s) => ({
            transactions: [adj, ...s.transactions],
            accounts: s.accounts.map((a) => (a.id === adj.accountId ? { ...a, storedBalance: a.storedBalance + adj.effect * adj.amount } : a)),
          }));
          audit("ፋይናንስ", "ማስተካከል", "ግብይት", id, `${original.ref} ተስተካከለ — ${input.reason}`);
          return ok(adj);
        },
        transferFunds: ({ fromId, toId, amount, date, description }) => {
          const periodError = financeDateError(date);
          if (periodError) return fail(periodError);
          if (fromId === toId) return fail(t.errors.sameAccount);
          if (!(amount > 0)) return fail(t.errors.amountInvalid);
          const by = useAuth.getState().userId ?? "system";
          const group = uuid();
          const base = { amount, date, description, paymentMethod: "bank_transfer" as const, status: "Verified" as const, transferGroupId: group, createdBy: by, createdAt: nowIso(), verifiedBy: by, verifiedAt: nowIso() };
          const out: Transaction = { ...base, id: uuid(), ref: nextRef(), type: "TransferOut", effect: -1, accountId: fromId };
          const inn: Transaction = { ...base, id: uuid(), ref: `ግብ-${String(get().transactions.length + 2).padStart(4, "0")}`, type: "TransferIn", effect: 1, accountId: toId };
          // Both legs are saved together (single DB transaction on the server).
          set((s) => ({
            transactions: [inn, out, ...s.transactions],
            accounts: s.accounts.map((a) =>
              a.id === fromId ? { ...a, storedBalance: a.storedBalance - amount } : a.id === toId ? { ...a, storedBalance: a.storedBalance + amount } : a,
            ),
          }));
          audit("ፋይናንስ", "ማስተላለፍ", "ግብይት", group, `${amount} ብር ተላለፈ`);
          return ok(undefined);
        },
        addAccount: (a) => {
          const acc: Account = { ...a, id: uuid(), storedBalance: a.openingBalance };
          set((s) => ({ accounts: [...s.accounts, acc] }));
          audit("ፋይናንስ", "ሂሳብ መክፈት", "ሂሳብ", acc.id, acc.name);
        },
        addFinanceCategory: (c) => {
          set((s) => ({ financeCategories: [...s.financeCategories, { ...c, id: uuid() }] }));
          audit("ፋይናንስ", "ምድብ መፍጠር", "ምድብ", "-", c.name);
        },
        recordContribution: ({ studentId, period, amount, accountId }) => {
          if (get().contributions.some((c) => c.studentId === studentId && c.period === period)) {
            return fail(t.errors.duplicateContribution);
          }
          const match = /^(\d{4})-(0[1-9]|1[0-3])$/.exec(period);
          if (!match) return fail(t.validation.invalid);
          // The selected Ethiopian month owns the financial date; today's date may belong to another budget year.
          const contributionDate = ethToIso({ year: Number(match[1]), month: Number(match[2]), day: 1 });
          const st = get().students.find((s) => s.id === studentId);
          const res = get().addTransaction({
            type: "Income",
            accountId,
            categoryId: "fc-contrib",
            amount,
            date: contributionDate,
            description: `ወርሃዊ መዋጮ — ${st?.fullName ?? ""} (${period})`,
            paymentMethod: "cash",
            contributorId: studentId,
          });
          if (!res.ok) return res;
          const c: Contribution = { id: uuid(), studentId, period, amount, paidDate: contributionDate, transactionId: res.value.id };
          set((s) => ({ contributions: [...s.contributions, c] }));
          return ok(undefined);
        },
        acknowledgeExpense: (id) => {
          set((s) => ({ settings: { ...s.settings, acknowledgedExpenseIds: [...s.settings.acknowledgedExpenseIds, id] } }));
          audit("ፋይናንስ", "ግምገማ", "ግብይት", id, "ከገደብ በላይ ወጪ ታይቷል");
        },

        addAsset: (a) => {
          if (lockedYear("financial", undefined, a.acquiredDate)) return fail(t.history.errors.locked);
          const asset: Asset = { ...a, id: uuid(), code: `ንብ-${String(get().assets.length + 1).padStart(3, "0")}` };
          set((s) => ({ assets: [...s.assets, asset] }));
          audit("ንብረት", "መመዝገብ", "ንብረት", asset.id, asset.name);
          return ok(asset);
        },
        updateAsset: (id, patch) => {
          const previous = get().assets.find(a => a.id === id);
          if (blockVoid(!!previous && lockedYear("financial", undefined, previous.acquiredDate) || !!patch.acquiredDate && lockedYear("financial", undefined, patch.acquiredDate))) return;
          set((s) => ({ assets: s.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
          audit("ንብረት", "ማሻሻል", "ንብረት", id, get().assets.find((a) => a.id === id)?.name ?? "");
        },
        addAssetCategory: (c) => {
          set((s) => ({ assetCategories: [...s.assetCategories, { ...c, id: uuid() }] }));
        },
        issueAsset: (input) => {
          const asset = get().assets.find((a) => a.id === input.assetId);
          if (!asset) return fail(t.errors.notFound);
          if (!(input.quantity > 0)) return fail(t.errors.amountInvalid);
          if (input.quantity > availableQuantity(asset, get().assetIssues)) return fail(t.errors.insufficientStock);
          const issue: AssetIssue = { ...input, id: uuid(), returnedQuantity: 0, damagedOnReturn: 0, missingOnReturn: 0, status: "issued" };
          set((s) => ({ assetIssues: [issue, ...s.assetIssues] }));
          audit("ንብረት", "መስጠት", "ንብረት", asset.id, `${input.quantity} ${asset.name} ለ${input.recipientName} ተሰጠ`);
          return ok(issue);
        },
        returnAsset: (issueId, input) => {
          const issue = get().assetIssues.find((i) => i.id === issueId);
          if (!issue) return fail(t.errors.notFound);
          const asset = get().assets.find((a) => a.id === issue.assetId);
          if (!asset) return fail(t.errors.notFound);
          const err = validateReturn(issue, input);
          if (err === "exceeds_outstanding") return fail(t.errors.exceedsOutstanding);
          if (err === "empty") return fail(t.errors.emptyReturn);
          if (err === "negative") return fail(t.errors.negative);
          const next = applyReturn(asset, issue, input, todayIso());
          set((s) => ({
            assets: s.assets.map((a) => (a.id === asset.id ? next.asset : a)),
            assetIssues: s.assetIssues.map((i) => (i.id === issueId ? next.issue : i)),
          }));
          audit("ንብረት", "መመለስ", "ንብረት", asset.id, `${asset.name}፦ ${input.returned} ተመለሰ፣ ${input.damaged} ተበላሸ፣ ${input.missing} ጠፋ`);
          return ok(undefined);
        },
        recordDamage: (assetId, quantity, note) => {
          const asset = get().assets.find((a) => a.id === assetId);
          if (!asset) return fail(t.errors.notFound);
          if (!(quantity > 0)) return fail(t.errors.amountInvalid);
          if (quantity > availableQuantity(asset, get().assetIssues)) return fail(t.errors.insufficientStock);
          set((s) => ({ assets: s.assets.map((a) => (a.id === assetId ? { ...a, damagedQuantity: a.damagedQuantity + quantity } : a)) }));
          audit("ንብረት", "ብልሽት መመዝገብ", "ንብረት", assetId, `${quantity} ${asset.name} ተበላሸ — ${note}`);
          return ok(undefined);
        },
        recordMissing: (assetId, quantity, note) => {
          const asset = get().assets.find((a) => a.id === assetId);
          if (!asset) return fail(t.errors.notFound);
          if (!(quantity > 0)) return fail(t.errors.amountInvalid);
          if (quantity > availableQuantity(asset, get().assetIssues)) return fail(t.errors.insufficientStock);
          set((s) => ({ assets: s.assets.map((a) => (a.id === assetId ? { ...a, totalQuantity: a.totalQuantity - quantity } : a)) }));
          audit("ንብረት", "መጥፋት መመዝገብ", "ንብረት", assetId, `${quantity} ${asset.name} ጠፋ — ${note}`);
          return ok(undefined);
        },
        addMaintenance: (m) => {
          const asset = get().assets.find((a) => a.id === m.assetId);
          if (!asset) return fail(t.errors.notFound);
          if (lockedYear("financial", undefined, m.date)) return fail(t.history.errors.locked);
          if (m.quantity > asset.damagedQuantity) return fail(t.errors.insufficientStock);
          set((s) => ({ assetMaintenance: [{ ...m, id: uuid(), status: "in_progress" }, ...s.assetMaintenance] }));
          audit("ንብረት", "ጥገና መመዝገብ", "ንብረት", m.assetId, `${asset.name} — ${m.description}`);
          return ok(undefined);
        },
        completeMaintenance: (id) => {
          const m = get().assetMaintenance.find((x) => x.id === id);
          if (!m || m.status === "completed") return;
          set((s) => ({
            assetMaintenance: s.assetMaintenance.map((x) => (x.id === id ? { ...x, status: "completed" } : x)),
            assets: s.assets.map((a) => (a.id === m.assetId ? { ...a, damagedQuantity: Math.max(0, a.damagedQuantity - m.quantity) } : a)),
          }));
          audit("ንብረት", "ጥገና ማጠናቀቅ", "ንብረት", m.assetId, m.description);
        },
        allocateToEvent: (eventId, assetId, quantity) => {
          const s = get();
          const asset = s.assets.find((a) => a.id === assetId);
          if (!asset) return fail(t.errors.notFound);
          if (!(quantity > 0)) return fail(t.errors.amountInvalid);
          if (quantity > allocatableForEvent(asset, s.assetIssues, s.eventAllocations, s.events, eventId)) {
            return fail(t.errors.insufficientStock);
          }
          set((st) => ({ eventAllocations: [...st.eventAllocations, { id: uuid(), eventId, assetId, quantity }] }));
          audit("ንብረት", "ለዝግጅት መመደብ", "ንብረት", assetId, `${quantity} ${asset.name}`);
          return ok(undefined);
        },
        removeAllocation: (id) => set((s) => ({ eventAllocations: s.eventAllocations.filter((a) => a.id !== id) })),

        saveHistoryMutation: (mutation) => {
          const state = get();
          const actor = schoolActor(state);
          const ctx = { tenantId: state.tenantId ?? "", schoolSlug: state.tenantSlug ?? "", role: actor?.role, userId: actor?.id ?? "" };
          if (!actor || !useAuth.getState().token || actor.tenantId !== ctx.tenantId) return fail(t.history.errors.denied);
          const existing = state.historyMutations.find(m => m.record.id === mutation.record.id && m.kind === mutation.kind && JSON.stringify(m) === JSON.stringify(mutation));
          if (existing) return ok(undefined);
          const data = historicalRawData(ctx, state.historyMutations, state);
          const error = historyMutationError(mutation, data, ctx);
          if (error) return fail(t.history.errors[error]);
          set({ historyMutations: [...state.historyMutations, mutation] });
          // Year closing is the authoritative period state: mirror academic periods into the school's years.
          if (mutation.kind === "year" && mutation.record.kind === "academic") {
            const r = mutation.record;
            set((s) => ({ academicYears: addAcademicPeriod(s.academicYears, { id: r.id, name: `${r.year} ዓ.ም`, startDate: r.startDate, endDate: r.endDate }) }));
          } else if (mutation.kind === "period" && mutation.record.kind === "academic" && (mutation.record.status === "closed" || mutation.record.status === "reopened")) {
            const range = data.academicYears.find((y) => y.year === mutation.record.year);
            const fallback = academicYearDates(mutation.record.year);
            set((s) => ({ academicYears: applyAcademicPeriodStatus(s.academicYears, { startDate: range?.startDate ?? fallback.startDate, endDate: range?.endDate ?? fallback.calendarEndDate }, mutation.record.status as "closed" | "reopened") }));
          }
          if (mutation.kind !== "period") audit(t.history.title, mutation.kind === "correction" ? t.history.finance.correction : mutation.kind === "year" ? t.history.closing.addYear : t.history.document.versions, mutation.kind === "year" ? t.history.closing.year : t.history.title, mutation.record.id, mutation.kind === "correction" ? mutation.record.reason : mutation.kind === "year" ? `${t.history.closing[mutation.record.kind]} ${mutation.record.year}` : mutation.record.title);
          return ok(undefined);
        },
        applyOrganizationChange: (change) => {
          const state = get();
          const actor = state.users.find(u => u.id === useAuth.getState().userId);
          if (!can(actor?.role, change.entity === "department" ? "departments.manage" : "divisions.manage")) return fail(t.toast.noPermission);
          const error = organizationError(state, change, state.tenantId ?? DEFAULT_TENANT_ID);
          if (error) return fail(error);
          if (change.entity === "department") {
            const record = change.record;
            const head = state.users.find(u => u.id === record.headUserId);
            const next = { ...record, name: record.name.trim(), leaderName: head?.fullName ?? record.leaderName };
            set({ departments: [...state.departments.filter(d => d.id !== record.id), next] });
            if (head) set(s => ({ users: s.users.map(u => u.id === head.id ? { ...u, departmentId: record.id } : u) }));
          } else if (change.entity === "division") {
            set({ divisions: [...state.divisions.filter(d => d.id !== change.record.id), { ...change.record, name: change.record.name.trim() }] });
          } else {
            set({ levels: [...state.levels.filter(l => l.id !== change.record.id), { ...change.record, name: change.record.name.trim() }] });
          }
          audit(t.organization.organization, t.actions.save, change.entity, change.record.id, change.record.name);
          return ok(undefined);
        },
        addDepartment: (d) => {
          set((s) => ({ departments: [...s.departments, { ...d, id: uuid() }] }));
          audit("መምሪያዎች", "መፍጠር", "መምሪያ", "-", d.name);
        },
        addDepartmentMember: (m) => {
          set((s) => ({ departmentMembers: [...s.departmentMembers, { ...m, id: uuid() }] }));
          audit("መምሪያዎች", "አባል መጨመር", "መምሪያ", m.departmentId, m.name);
        },
        removeDepartmentMember: (id) => {
          const m = get().departmentMembers.find((x) => x.id === id);
          set((s) => ({ departmentMembers: s.departmentMembers.filter((x) => x.id !== id) }));
          audit("መምሪያዎች", "አባል ማስወገድ", "መምሪያ", m?.departmentId ?? "", m?.name ?? "");
        },
        addProject: (p) => {
          if (p.tenant_id && p.tenant_id !== get().tenantId) return fail(t.history.errors.denied);
          const periodError = financeDateError(p.startDate);
          if (periodError) return fail(periodError);
          const tid = get().tenantId;
          set((s) => ({ devProjects: [{ ...p, ...(tid ? { tenant_id: tid } : {}), id: uuid(), spent: 0, progress: 0 }, ...s.devProjects] }));
          audit("ልማት", "መፍጠር", "ፕሮጀክት", "-", p.title);
          return ok(undefined);
        },
        updateProjectProgress: (projectId, progress, note) => {
          const actor = currentActor(get().users);
          const clamped = Math.max(0, Math.min(100, Math.round(progress)));
          const tid = get().tenantId;
          set((s) => ({
            devProjects: s.devProjects.map((p) =>
              p.id === projectId ? { ...p, progress: clamped, status: clamped === 100 ? "completed" : p.status === "planned" ? "active" : p.status } : p,
            ),
            progressReports: [{ id: uuid(), ...(tid ? { tenant_id: tid } : {}), projectId, date: todayIso(), progress: clamped, note, author: actor.name }, ...s.progressReports],
          }));
          audit("ልማት", "ሂደት ማሻሻል", "ፕሮጀክት", projectId, `ሂደት ${clamped}% ደረሰ`);
        },
        updateProject: (id, patch) => {
          const original = get().devProjects.find(p => p.id === id);
          if (!original) return fail(t.errors.notFound);
          if (original.tenant_id && original.tenant_id !== get().tenantId || patch.tenant_id && patch.tenant_id !== get().tenantId) return fail(t.history.errors.denied);
          const periodError = financeDateError(original.startDate) ?? financeDateError(patch.startDate ?? original.startDate);
          if (periodError) return fail(periodError);
          set(s => ({ devProjects: s.devProjects.map(p => p.id === id ? { ...p, ...patch } : p) }));
          return ok(undefined);
        },
        addMezmur: (m) => {
          const mz: Mezmur = { ...m, id: uuid(), createdAt: todayIso() };
          set((s) => ({ mezmurs: [mz, ...s.mezmurs] }));
          audit("መዝሙር", "መፍጠር", "መዝሙር", mz.id, mz.title);
          return mz;
        },
        updateMezmur: (id, patch) => {
          set((s) => ({ mezmurs: s.mezmurs.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
          audit("መዝሙር", "ማሻሻል", "መዝሙር", id, get().mezmurs.find((m) => m.id === id)?.title ?? "");
        },
        addPractice: (p) => set((s) => ({ practiceSchedules: [...s.practiceSchedules, { ...p, id: uuid() }] })),
        addArtsProgram: (p) => set((s) => ({ artsPrograms: [...s.artsPrograms, { ...p, id: uuid() }] })),
        updateArtsProgram: (id, patch) => set((s) => ({ artsPrograms: s.artsPrograms.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),

        addEvent: (e) => {
          const periodError = financeDateError(e.startDate);
          if (periodError) return fail(periodError);
          set((s) => ({ events: [...s.events, { ...e, id: uuid() }] }));
          audit("ዝግጅቶች", "መፍጠር", "ዝግጅት", "-", e.title);
          return ok(undefined);
        },
        updateEvent: (id, patch) => {
          const original = get().events.find(e => e.id === id);
          if (!original) return fail(t.errors.notFound);
          const periodError = financeDateError(original.startDate) ?? financeDateError(patch.startDate ?? original.startDate);
          if (periodError) return fail(periodError);
          set(s => ({ events: s.events.map(e => e.id === id ? { ...e, ...patch } : e) }));
          return ok(undefined);
        },
        addTask: (tk) => {
          const state = get();
          const actor = schoolActor(state, 'education');
          const tenant = { id: state.tenantId ?? DEFAULT_TENANT_ID, slug: state.tenantSlug ?? DEFAULT_TENANT_SLUG };
          if (!actor || !can(actor.role, 'tasks.manage')) return fail(t.toast.noPermission);
          if (tk.tenant_id && tk.tenant_id !== tenant.id || tk.schoolSlug && tk.schoolSlug !== tenant.slug) return fail(t.toast.noPermission);
          const person = taskRecipients(actor, state.users, state.teachers, state.students, tenant).find(u => u.id === tk.assigneeUserId);
          const departmentId = actor.role === 'education_head' ? actor.departmentId : tk.departmentId;
          const department = state.departments.find(d => d.id === departmentId && d.tenant_id === tenant.id && d.active !== false);
          if (!tk.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(tk.dueDate) || !['Pending','InProgress','Completed'].includes(tk.status) || !['low','normal','high'].includes(tk.priority) || (tk.assigneeUserId ? !person : !department) || (actor.role === 'education_head' && (!department || tk.departmentId && tk.departmentId !== department.id)) || tk.eventId && !state.events.some(e => e.id === tk.eventId)) return fail(t.workspace.invalid);
          const replay = state.tasks.find(row => tk.id && row.id === tk.id || tk.clientUuid && row.clientUuid === tk.clientUuid);
          if (replay) return taskManageAllowed(replay, actor, tenant) ? ok(replay) : fail(t.toast.noPermission);
          const { id, ...input } = tk;
          const row: Task = { ...input, id: id ?? uuid(), tenant_id: tenant.id, schoolSlug: tenant.slug, title: tk.title.trim(), description: tk.description.trim(), assigneeName: person?.fullName ?? department?.name ?? '', ...(departmentId ? { departmentId } : {}), createdAt: todayIso() };
          set({ tasks: [row, ...state.tasks] });
          audit(t.workspace.tasks, t.actions.create, t.workspace.tasks, row.id, row.title);
          return ok(row);
        },
        updateTaskStatus: (id, status) => {
          const state = get();
          const actor = schoolActor(state, 'education') ?? schoolActor(state);
          const task = state.tasks.find(row => row.id === id);
          const tenant = { id: state.tenantId ?? DEFAULT_TENANT_ID, slug: state.tenantSlug ?? DEFAULT_TENANT_SLUG };
          if (!actor || !task || task.tenant_id && task.tenant_id !== tenant.id || task?.schoolSlug && task.schoolSlug !== tenant.slug || !['Pending','InProgress','Completed'].includes(status)) return fail(t.toast.noPermission);
          if (!taskManageAllowed(task, actor, tenant) && !taskVisibleToUser(task, actor, leadershipAccess(state, actor).scope)) return fail(t.toast.noPermission);
          set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, status } : x)) }));
          audit("ተግባራት", "ሁኔታ መቀየር", "ተግባር", id, t.status[status]);
          return ok(undefined);
        },
        addAnnouncement: (a) => {
          const state = get();
          const actor = schoolActor(state);
          if (!actor) return fail(t.toast.noPermission);
          return saveAnnouncementRecord({ ...a, id: uuid(), tenant_id: a.tenant_id ?? state.tenantId ?? DEFAULT_TENANT_ID, schoolSlug: a.schoolSlug ?? state.tenantSlug ?? DEFAULT_TENANT_SLUG, createdAt: nowIso(), readBy: [actor.id], authorId: actor.id, authorName: actor.fullName });
        },
        saveAnnouncement: (announcement) => saveAnnouncementRecord(announcement),
        validateAnnouncement: (announcement) => {
          const error = announcementError(announcement);
          return error ? fail(error) : ok(null);
        },
        markAnnouncementRead: (id) => {
          const state = get();
          const actor = schoolActor(state);
          const tenantId = state.tenantId ?? DEFAULT_TENANT_ID;
          const schoolSlug = state.tenantSlug ?? DEFAULT_TENANT_SLUG;
          const announcement = state.announcements.find((row) => row.id === id);
          if (!actor || !announcement || !announcementVisibleToUser(announcement, actor, state.students, state.classes, tenantId, schoolSlug, leadershipAccess(state, actor).scope)) return fail(t.toast.noPermission);
          set({ announcements: state.announcements.map((row) => row.id === id ? { ...row, readBy: [...new Set([...row.readBy, actor.id])] } : row) });
          return ok(undefined);
        },
        markNotificationRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
        markAllNotificationsRead: (ids) => set((s) => ({ notifications: s.notifications.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) })),
        pushNotification: (n) => set((s) => ({ notifications: [{ ...n, id: uuid(), createdAt: nowIso(), read: false }, ...s.notifications] })),
      };
    },
    {
      name: "ssms-db-v1",
      version: 18,
      // v14 adds tenant-owned membership and leadership history without replacing saved records.
      migrate: (persisted, version) => migrateDbData(persisted, version, activeDbSlug),
      // Each school persists under its own key (see tenantDbKey) — the key follows activateTenant.
      storage: createJSONStorage(() => ({
        getItem: () => localStorage.getItem(activeDbKey),
        setItem: (_name: string, value: string) => localStorage.setItem(activeDbKey, value),
        removeItem: () => localStorage.removeItem(activeDbKey),
      })),
      partialize: (s) => {
        const out: Partial<DbData> = {};
        for (const k of Object.keys(seedData()) as Array<keyof DbData>) {
          (out as Record<string, unknown>)[k] = s[k];
        }
        return out as DbData;
      },
    },
  ),
);
