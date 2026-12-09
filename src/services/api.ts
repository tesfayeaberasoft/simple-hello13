import { historicalRawData } from "@/features/historical-data/services/historicalDataService";
import { financialEntryError } from "@/features/historical-data/rules/part3Rules";
import type { HistoryMutation } from "@/features/historical-data/types/part2";
import type { TeacherInput } from "@/lib/rules/teacher-registration";
import type { TaskInput } from '@/lib/rules/tasks';
import type { SchoolClass } from "@/types/models";
import type { ScorePublication } from '@/lib/rules/score-publication';
import type { Phase3Mutation } from "@/types/phase3";
/**
 * SSMS `/api/v1` REST client.
 *
 * When `VITE_API_BASE_URL` is set, requests go to the real (PHP) server as JSON with a bearer token.
 * Otherwise a local mock adapter answers the same endpoints from the on-device store, so the whole
 * app runs today with sample data and swapping in the server only touches this file.
 */
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { usePlatform } from "@/stores/platform";
import { useTenant } from "@/stores/tenant";
import { apiRequest, tenantPath, usingMockApi as clientUsingMockApi } from "@/services/apiClient";
import { managerToUser } from "@/lib/rules/schools";
import { checkTenantLogin, findAssignedManager } from "@/lib/rules/login";
import { DEMO_PASSWORD } from "@/data/mock";
import { t } from "@/i18n";
import { uuid } from "@/lib/format";
import type { Announcement, Assessment, AttendanceRecord, AttendanceSession, AttendanceSource, OrganizationChange, AssetIssue, LessonSchedule, TaskStatus, User, Weekday } from "@/types/models";
import type { Student } from "@/types/models";
import type { LeadershipAssignment, LeadershipPolicy, LeadershipPosition } from "@/features/leadership/types/leadership.types";
import type { ReturnInput } from "@/lib/rules/assets";
import type { MembershipEnrollment, MembershipEvent, StudentDocument } from "@/features/membership/types/membership.types";
import { readStudentDocumentForUpload } from "@/features/membership/services/studentDocumentStorage";

export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | { ok: false; error: string; status: number; conflict?: boolean };

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export const API_PREFIX = "/api/v1";
const MAX_FAILED_LOGINS = 5;

export function usingMockApi(): boolean {
  return clientUsingMockApi();
}
export interface MembershipStudentHistoryDto {
  enrollments: MembershipEnrollment[];
  events: MembershipEvent[];
  leadership: LeadershipAssignment[];
  attendance: AttendanceSession[];
  academics: Assessment[];
  documents: StudentDocument[];
}

async function httpRequest<T>(method: Method, path: string, body?: unknown, idempotencyKey?: string): Promise<ApiResult<T>> {
  const formData = typeof FormData !== "undefined" && body instanceof FormData ? body : undefined;
  return apiRequest<T>(`${API_PREFIX}${path}`, {
    method,
    ...(formData ? { formData } : body !== undefined ? { body } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
    ...(path === "/auth/login" ? { raw: true } : {}),
  });
}

/* ---------------- Mock adapter ---------------- */

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const okR = <T,>(data: T, status = 200): ApiResult<T> => ({ ok: true, data, status });
const errR = (error: string, status = 422, conflict = false): ApiResult<never> => ({ ok: false, error, status, conflict });

type Handler = (params: Record<string, string>, body: unknown) => ApiResult<unknown>;
interface MockRoute {
  method: Method;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}
const routes: MockRoute[] = [];
function route(method: Method, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp(
    "^" +
      path.replace(/:([a-zA-Z]+)/g, (_, k: string) => {
        keys.push(k);
        return "([^/]+)";
      }) +
      "$",
  );
  routes.push({ method, pattern, keys, handler });
}
function schoolPath(path: string): string {
  return tenantPath(useAuth.getState().tenantSlug ?? undefined, path);
}
function isActiveSchoolRequest(slug: string | undefined): boolean {
  return slug === (useDb.getState().tenantSlug ?? undefined);
}

export interface MemberExitInput { studentId: string; date: string; reason: string; approvedBy?: string; notes?: string; eventId?: string }
export interface MemberReactivationInput {
  studentId: string; date: string; academicYearId: string; classId: string;
  divisionId?: string; levelId?: string; reason?: string; restoreAccount: boolean;
  eventId?: string; enrollmentId?: string;
}
export interface LeadershipAccountStatusInput { studentId: string; active: boolean; reason: string }
export interface LeadershipProfileUpdateInput { studentId: string; fullName: string; phone: string; email: string }
export interface LeadershipPasswordResetInput { studentId: string; temporaryPassword: string }

route("GET", "/tenants/:school/students", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  return okR(state.students.filter((student) => student.tenantId === state.tenantId));
});
route("GET", "/tenants/:school/students/:id", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const student = state.students.find((row) => row.id === params["id"] && row.tenantId === state.tenantId);
  return student ? okR(student) : errR(t.errors.notFound, 404);
});
route("GET", "/tenants/:school/students/:id/history", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const student = state.students.find((row) => row.id === params["id"] && row.tenantId === state.tenantId);
  if (!student) return errR(t.errors.notFound, 404);
  return okR({
    enrollments: state.membershipEnrollments.filter((row) => row.tenant_id === state.tenantId && row.studentId === student.id),
    events: state.membershipEvents.filter((row) => row.tenant_id === state.tenantId && row.studentId === student.id),
    leadership: state.leadershipAssignments.filter((row) => row.tenant_id === state.tenantId && row.studentId === student.id),
    attendance: state.attendanceSessions.filter((row) => row.records.some((entry) => entry.studentId === student.id)),
    academics: state.assessments.filter((row) => row.tenant_id === state.tenantId && row.studentId === student.id),
    documents: state.studentDocuments.filter((row) => row.tenant_id === state.tenantId && row.studentId === student.id),
  });
});
route("GET", "/tenants/:school/students/:id/documents", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  if (!state.students.some((row) => row.id === params["id"] && row.tenantId === state.tenantId)) return errR(t.errors.notFound, 404);
  return okR(state.studentDocuments.filter((row) => row.tenant_id === state.tenantId && row.studentId === params["id"]));
});
route("POST", "/tenants/:school/students/:id/documents", (params, body) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  if (!(body instanceof FormData) || !body.get("file")) return errR(t.membershipLeadership.documentErrors.fileMissing);
  let document: StudentDocument;
  try {
    document = JSON.parse(String(body.get("metadata") ?? "")) as StudentDocument;
  } catch {
    return errR(t.validation.invalid);
  }
  if (document.studentId !== params["id"] || document.tenant_id !== state.tenantId) return errR(t.toast.noPermission, 403);
  const result = state.saveStudentDocument({ ...document, syncStatus: "synced" });
  return result.ok ? okR(result.value, 201) : errR(result.error, 422);
});
route("PATCH", "/tenants/:school/students/:id/documents/:documentId/archive", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const document = state.studentDocuments.find((row) =>
    row.id === params["documentId"] && row.studentId === params["id"] && row.tenant_id === state.tenantId,
  );
  if (!document) return errR(t.errors.notFound, 404);
  const result = state.archiveStudentDocument(document.id);
  return result.ok ? okR(null) : errR(result.error, 422);
});
route("GET", "/tenants/:school/leadership", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  return okR(state.leadershipAssignments.filter((row) => row.tenant_id === state.tenantId && row.status === "active"));
});
route("GET", "/tenants/:school/leadership/history", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  return okR(state.leadershipAssignments.filter((row) => row.tenant_id === state.tenantId));
});
route("GET", "/tenants/:school/leadership/policies", (params) => {
  const state = useDb.getState();
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  return okR(state.leadershipPolicies.filter((row) => row.tenant_id === state.tenantId));
});
route("POST", "/tenants/:school/students/:id/exit", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const input = body as MemberExitInput;
  if (input.studentId !== params["id"]) return errR(t.validation.invalid);
  const result = useDb.getState().archiveStudentMember(input);
  return result.ok ? okR(null, 201) : errR(result.error, 422);
});
route("POST", "/tenants/:school/students/:id/reactivate", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const input = body as MemberReactivationInput;
  if (input.studentId !== params["id"]) return errR(t.validation.invalid);
  const result = useDb.getState().reactivateStudentMember(input);
  return result.ok ? okR(null, 201) : errR(result.error, 422);
});
route("POST", "/tenants/:school/leadership/assign", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const result = useDb.getState().assignStudentLeader(body as Omit<LeadershipAssignment, "tenant_id" | "status">);
  return result.ok ? okR(result.value, 201) : errR(result.error, 422);
});
route("POST", "/tenants/:school/leadership/:id/transfer", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const input = body as { assignment: Omit<LeadershipAssignment, "tenant_id" | "status" | "startDate" | "endDate" | "reason" | "transferredToId"> & { transferDate: string } };
  const result = useDb.getState().transferStudentLeader(params["id"] ?? "", input.assignment);
  return result.ok ? okR(result.value, 201) : errR(result.error, 422);
});
route("POST", "/tenants/:school/leadership/:id/end", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const result = useDb.getState().endStudentLeadership(params["id"] ?? "", body as { endDate: string; status: "completed" | "removed"; reason: string; approvedBy?: string; notes?: string });
  return result.ok ? okR(null) : errR(result.error, 422);
});
route("PATCH", "/tenants/:school/leadership/students/:id/account", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const input = body as LeadershipAccountStatusInput;
  if (input.studentId !== params["id"]) return errR(t.validation.invalid);
  const result = useDb.getState().setLeaderAccountActive(input.studentId, input.active, input.reason);
  return result.ok ? okR(null) : errR(result.error, 422);
});
route("PATCH", "/tenants/:school/leadership/students/:id/profile", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const input = body as LeadershipProfileUpdateInput;
  if (input.studentId !== params["id"]) return errR(t.validation.invalid);
  const result = useDb.getState().updateLeaderProfile(input.studentId, input);
  return result.ok ? okR(null) : errR(result.error, 422);
});
route("POST", "/tenants/:school/leadership/students/:id/reset-password", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const input = body as LeadershipPasswordResetInput;
  if (input.studentId !== params["id"]) return errR(t.validation.invalid);
  const result = useDb.getState().resetLeaderPassword(input.studentId, input.temporaryPassword);
  return result.ok ? okR(null) : errR(result.error, 422);
});
route("PUT", "/tenants/:school/leadership/policies", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const result = useDb.getState().saveLeadershipPolicy(body as Omit<LeadershipPolicy, "tenant_id">);
  return result.ok ? okR(result.value) : errR(result.error, 422);
});
route("POST", "/tenants/:school/leadership/positions", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const result = useDb.getState().saveLeadershipPosition(body as Omit<LeadershipPosition, "tenant_id">);
  return result.ok ? okR(result.value, 201) : errR(result.error, 422);
});

export interface LoginBody {
  username: string;
  password: string;
  schoolSlug?: string;
}
export interface LoginResponse {
  token: string;
  user: User;
}

route("POST", "/auth/login", (_, body) => {
  const { username, password, schoolSlug } = body as LoginBody;
  const key = username.trim().toLowerCase();
  if (schoolSlug) {
    const school = useTenant.getState().getSchool(schoolSlug);
    if (!school) return errR(t.tenant.schoolNotFound, 404);
    if (school.status === "suspended") return errR(t.tenant.suspendedBody, 403);
    const managers = usePlatform.getState().managers;
    const matchedMgr = findAssignedManager(managers, school, username);
    if (matchedMgr) {
      if (password.trim() !== (matchedMgr.password ?? "").trim()) return errR(t.login.invalid, 401);
      return okR<LoginResponse>({ token: `mgr.${uuid()}`, user: { ...managerToUser(matchedMgr), schoolSlug: school.slug } });
    }
    const assignedMgr = managers.find((m) => m.schoolId === school.id);
    // Ensure we validate only against this tenant's own user list, never Baja's or another school's.
    if (useDb.getState().tenantSlug !== school.slug) {
      useDb.getState().activateTenant(school, assignedMgr ? managerToUser(assignedMgr) : undefined);
    }
  }
  const db = useDb.getState();
  const school = schoolSlug ? useTenant.getState().getSchool(schoolSlug) : undefined;
  // Platform-assigned managers are verified only by their canonical account above, so a stale school-side copy can't sign in.
  const platformIds = school ? new Set(usePlatform.getState().managers.filter((m) => m.schoolId === school.id).map((m) => m.id)) : new Set<string>();
  const res = checkTenantLogin({
    users: db.users.filter((u) => !platformIds.has(u.id)),
    students: db.students,
    username,
    password,
    tenant: school ? { id: school.id, slug: school.slug } : null,
    fallbackPassword: DEMO_PASSWORD,
    maxFailed: MAX_FAILED_LOGINS,
    newId: uuid,
    today: new Date().toISOString().slice(0, 10),
  });
  if (!res.ok) {
    if (res.reason === "invalid") {
      const u = db.users.find((x) => x.username.trim().toLowerCase() === key);
      if (u) db.updateUser(u.id, { failedLogins: u.failedLogins + 1 });
    }
    return errR(res.reason === "inactive" ? t.login.inactive : res.reason === "locked" ? t.login.locked : t.login.invalid, res.reason === "invalid" ? 401 : res.reason === "locked" ? 423 : 403);
  }
  if (res.createdFromStudent) useDb.setState((st) => ({ users: [...st.users, res.user] }));
  const patch = { failedLogins: 0, lastLogin: new Date().toISOString().slice(0, 19) };
  useDb.getState().updateUser(res.user.id, patch);
  return okR<LoginResponse>({ token: `demo.${uuid()}`, user: { ...res.user, ...patch } });
});

route("POST", "/announcements", (_, body) => {
  const result = useDb.getState().saveAnnouncement(body as Announcement);
  return result.ok ? okR(result.value, 201) : errR(result.error, 422);
});

route("POST", "/phase3/records", (_,body) => {
  const record=(body as Phase3Mutation).record;
  const result=useDb.getState().savePhase3(record);
  return result.ok?okR(result.value):errR(result.error,422);
});
route("POST", "/phase3/records/:id/read", (params) => {
  const result=useDb.getState().markPhase3Read(params["id"]??"");
  return result.ok?okR(null):errR(result.error,403);
});
route("POST", "/tenants/:school/history/mutations", (params, body) => {
  if (!isActiveSchoolRequest(params["school"])) return errR(t.toast.noPermission, 403);
  const result = useDb.getState().saveHistoryMutation(body as HistoryMutation);
  return result.ok ? okR(null, 201) : errR(result.error, 422);
});
route("POST", "/auth/logout", () => okR(null));

route("POST", "/attendance/sessions", (_, body) => {
  const b = body as AttendanceInput;
  const r = useDb.getState().submitAttendance(b);
  if (!r.ok) return errR(r.error, r.error === t.errors.attendanceConflict ? 409 : 422, r.error === t.errors.attendanceConflict);
  return okR(r.value, 201);
});

route("POST", "/classes", (_, body) => {
  const r = useDb.getState().saveClass(body as SchoolClass);
  return r.ok ? okR(null) : errR(r.error, 403);
});
route("POST", "/education/teachers", (_, body) => {
  const r = useDb.getState().saveTeacher(body as TeacherInput);
  return r.ok ? okR(r.value, 201) : errR(r.error, 403);
});
route("POST", "/education/assessments", (_, body) => {
  const r = useDb.getState().saveAssessment(body as Omit<Assessment, "id" | "tenant_id">);
  return r.ok ? okR(r.value, 201) : errR(r.error, 403);
});
route('POST', '/education/publications', (_, body) => {
  const r = useDb.getState().publishScores(body as ScorePublication);
  return r.ok ? okR(r.value, 201) : errR(r.error, 403);
});
route("POST", "/education/schedules", (_, body) => {
  const r = useDb.getState().saveSchedule(body as Omit<LessonSchedule, "id" | "tenant_id"> & { id?: string });
  return r.ok ? okR(r.value, 201) : errR(r.error, 422);
});
route("DELETE", "/education/schedules/:id", (params) => {
  const id = params["id"] ?? "";
  if (!useDb.getState().lessonSchedules.some((lesson) => lesson.id === id)) return errR(t.errors.notFound, 404);
  const result = useDb.getState().removeSchedule(id);
  return result.ok ? okR(null) : errR(result.error, 403);
});

route("POST", "/organization/records", (_, body) => {
  const r = useDb.getState().applyOrganizationChange(body as OrganizationChange);
  return r.ok ? okR(null) : errR(r.error);
});
route("PATCH", "/attendance/sessions/:id", (params, body) => {
  const b = body as AttendanceCorrectionInput;
  const r = useDb.getState().correctAttendance(params["id"] ?? "", b.records, b.reason);
  return r.ok ? okR(null) : errR(r.error);
});

route('POST', '/tasks', (_, body) => {
  const result = useDb.getState().addTask(body as TaskInput);
  return result.ok ? okR(result.value, 201) : errR(result.error, 403);
});
route("PATCH", "/tasks/:id/status", (p, body) => {
  const db = useDb.getState();
  if (!db.tasks.some((x) => x.id === p["id"])) return errR(t.errors.notFound, 404);
  const result = db.updateTaskStatus(p["id"] ?? "", (body as { status: TaskStatus }).status);
  return result.ok ? okR(null) : errR(result.error, 403);
});

route("POST", "/assets/issues", (_, body) => {
  const r = useDb.getState().issueAsset(body as AssetIssueInput);
  return r.ok ? okR(r.value, 201) : errR(r.error, 409, true);
});

route("POST", "/assets/issues/:id/return", (p, body) => {
  const r = useDb.getState().returnAsset(p["id"] ?? "", body as ReturnInput);
  return r.ok ? okR(null) : errR(r.error, 422);
});

route("POST", "/finance/payments", (_, body) => {
  const b = body as FinancePaymentInput;
  const state = useDb.getState();
  const ctx = { tenantId: state.tenantId ?? "", schoolSlug: state.tenantSlug ?? "", role: undefined };
  const error = financialEntryError(historicalRawData(ctx, state.historyMutations, state), ctx, b.date);
  if (error) return errR(t.history.errors[error], 422);
  if (!b.amount || b.amount <= 0) return errR(t.validation.positive, 422);
  return okR({ ...b, confirmed: true }, 201);
});

async function mockRequest<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>> {
  const { userId, tenantSlug, token } = useAuth.getState();
  await delay(180 + Math.random() * 220);
  const current = useAuth.getState();
  if (current.userId !== userId || current.tenantSlug !== tenantSlug || current.token !== token) {
    return errR(t.toast.noPermission, 403);
  }
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.pattern.exec(path);
    if (!m) continue;
    const params: Record<string, string> = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1] ?? "")));
    return r.handler(params, body) as ApiResult<T>;
  }
  return errR(t.errors.notFound, 404);
}

export function request<T>(method: Method, path: string, body?: unknown, idempotencyKey?: string): Promise<ApiResult<T>> {
  return !usingMockApi() ? httpRequest<T>(method, path, body, idempotencyKey) : mockRequest<T>(method, path, body);
}

/* ---------------- Typed endpoints ---------------- */

export interface FinancePaymentInput {
  amount: number;
  description: string;
  date: string;
  accountId?: string;
  clientUuid?: string;
}

export interface AttendanceInput {
  classId: string;
  source?: AttendanceSource;
  academicYearId?: string;
  date: string;
  sessionName: string;
  scheduleId?: string;
  day?: Weekday;
  time?: string;
  records: AttendanceRecord[];
  clientUuid?: string;
}
export interface AttendanceCorrectionInput { id: string; records: AttendanceRecord[]; reason: string; }
export type AssetIssueInput = Omit<AssetIssue, "id" | "returnedQuantity" | "damagedOnReturn" | "missingOnReturn" | "status">;

export const api = {
  history: { save: (data: HistoryMutation, key: string) => request("POST", schoolPath("/history/mutations"), data, key) },
  membership: {
    list: () => request<Student[]>("GET", schoolPath("/students")),
    profile: (id: string) => request<Student>("GET", schoolPath(`/students/${encodeURIComponent(id)}`)),
    history: (id: string) => request<MembershipStudentHistoryDto>("GET", schoolPath(`/students/${encodeURIComponent(id)}/history`)),
    documents: (id: string) => request<StudentDocument[]>("GET", schoolPath(`/students/${encodeURIComponent(id)}/documents`)),
    uploadDocument: async (document: StudentDocument, key: string) => {
      const tenantId = useDb.getState().tenantId;
      const session = useAuth.getState();
      if (!tenantId || tenantId !== document.tenant_id) return errR(t.toast.noPermission, 403);
      let file: Blob;
      try {
        file = await readStudentDocumentForUpload(tenantId, document);
      } catch (error) {
        return errR(error instanceof Error ? error.message : t.membershipLeadership.documentErrors.fileMissing);
      }
      const current = useAuth.getState();
      if (useDb.getState().tenantId !== tenantId || current.userId !== session.userId || current.token !== session.token || current.tenantSlug !== session.tenantSlug) {
        return errR(t.toast.noPermission, 403);
      }
      const form = new FormData();
      form.append("metadata", JSON.stringify(document));
      form.append("file", file, document.fileName);
      return request<StudentDocument>("POST", schoolPath(`/students/${encodeURIComponent(document.studentId)}/documents`), form, key);
    },
    archiveDocument: (document: StudentDocument, key: string) => request<null>(
      "PATCH", schoolPath(`/students/${encodeURIComponent(document.studentId)}/documents/${encodeURIComponent(document.id)}/archive`), {}, key,
    ),
    exit: (input: MemberExitInput, key: string) => request("POST", schoolPath(`/students/${encodeURIComponent(input.studentId)}/exit`), input, key),
    reactivate: (input: MemberReactivationInput, key: string) => request("POST", schoolPath(`/students/${encodeURIComponent(input.studentId)}/reactivate`), input, key),
  },
  leadership: {
    current: () => request<LeadershipAssignment[]>("GET", schoolPath("/leadership")),
    history: () => request<LeadershipAssignment[]>("GET", schoolPath("/leadership/history")),
    assign: (input: Omit<LeadershipAssignment, "tenant_id" | "status">, key: string) => request("POST", schoolPath("/leadership/assign"), input, key),
    transfer: (id: string, assignment: Omit<LeadershipAssignment, "tenant_id" | "status" | "startDate" | "endDate" | "reason" | "transferredToId"> & { transferDate: string }, key: string) =>
      request("POST", schoolPath(`/leadership/${encodeURIComponent(id)}/transfer`), { assignment }, key),
    end: (id: string, input: { endDate: string; status: "completed" | "removed"; reason: string; approvedBy?: string; notes?: string }, key: string) =>
      request("POST", schoolPath(`/leadership/${encodeURIComponent(id)}/end`), input, key),
    policies: () => request<LeadershipPolicy[]>("GET", schoolPath("/leadership/policies")),
    savePolicy: (input: Omit<LeadershipPolicy, "tenant_id">, key: string) => request("PUT", schoolPath("/leadership/policies"), input, key),
    savePosition: (input: Omit<LeadershipPosition, "tenant_id">, key: string) => request("POST", schoolPath("/leadership/positions"), input, key),
    setAccountStatus: (input: LeadershipAccountStatusInput, key: string) => request("PATCH", schoolPath(`/leadership/students/${encodeURIComponent(input.studentId)}/account`), input, key),
    updateLeaderProfile: (input: LeadershipProfileUpdateInput, key: string) => request("PATCH", schoolPath(`/leadership/students/${encodeURIComponent(input.studentId)}/profile`), input, key),
    resetStudentPassword: (input: LeadershipPasswordResetInput, key: string) => request("POST", schoolPath(`/leadership/students/${encodeURIComponent(input.studentId)}/reset-password`), input, key),
  },
  publications: { publish: (data: ScorePublication, key: string) => request('POST', '/education/publications', data, key) },
  classes: { save: (data: SchoolClass, key: string) => request("POST", "/classes", data, key) },
  teachers: { save: (data: TeacherInput, key: string) => request("POST", "/education/teachers", data, key) },
  assessments: { save: (data: Omit<Assessment, "id" | "tenant_id">, key: string) => request("POST", "/education/assessments", data, key) },
  schedules: {
    save: (data: Omit<LessonSchedule, "id" | "tenant_id"> & { id?: string }, key: string) => request("POST", "/education/schedules", data, key),
    remove: (id: string, key: string) => request("DELETE", `/education/schedules/${encodeURIComponent(id)}`, undefined, key),
  },
  organization: { save: (data: OrganizationChange, key: string) => request("POST", "/organization/records", data, key) },
  phase3: { save: (data:Phase3Mutation,key:string)=>request("POST","/phase3/records",data,key), read:(id:string,key:string)=>request("POST",`/phase3/records/${encodeURIComponent(id)}/read`,{},key) },
  announcements: { save: (announcement: Announcement, key: string) => request("POST", "/announcements", announcement, key) },
  auth: {
    login: (body: LoginBody) => request<LoginResponse>("POST", "/auth/login", body),
    logout: () => request<null>("POST", "/auth/logout"),
  },
  attendance: {
    submit: (body: AttendanceInput) => request("POST", "/attendance/sessions", body, body.clientUuid),
    correct: (data: AttendanceCorrectionInput, key: string) => request("PATCH", `/attendance/sessions/${encodeURIComponent(data.id)}`, data, key),
  },
  tasks: {
    create: (data: TaskInput, clientUuid: string) => request('POST', '/tasks', { ...data, clientUuid }, clientUuid),
    updateStatus: (id: string, status: TaskStatus, clientUuid?: string) =>
      request<null>("PATCH", `/tasks/${encodeURIComponent(id)}/status`, { status }, clientUuid),
  },
  assets: {
    issue: (body: AssetIssueInput, clientUuid?: string) => request("POST", "/assets/issues", body, clientUuid),
    return: (issueId: string, body: ReturnInput, clientUuid?: string) =>
      request<null>("POST", `/assets/issues/${encodeURIComponent(issueId)}/return`, body, clientUuid),
  },
  finance: {
    recordPayment: (body: FinancePaymentInput, clientUuid?: string) =>
      request("POST", "/finance/payments", { ...body, ...(clientUuid ? { clientUuid } : {}) }, clientUuid),
  },
};
