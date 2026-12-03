import type { Student, User } from "@/types/models";
import type { MembershipEnrollment, MembershipEvent } from "../types/membership.types";
import type { LeadershipAssignment } from "@/features/leadership/types/leadership.types";

export interface MembershipState {
  tenantId: string;
  students: Student[];
  enrollments: MembershipEnrollment[];
  events: MembershipEvent[];
  assignments: LeadershipAssignment[];
  users: User[];
}

export type MembershipResult<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): MembershipResult<never> => ({ ok: false, error });

export function archiveMember(
  state: MembershipState,
  input: { studentId: string; date: string; reason: string; approvedBy?: string; notes?: string; eventId: string },
): MembershipResult<MembershipState> {
  const student = state.students.find((row) => row.id === input.studentId && row.tenantId === state.tenantId);
  if (!student) return fail("student_not_found");
  const replay = state.events.find((event) => event.id === input.eventId && event.tenant_id === state.tenantId);
  if (replay) {
    return replay.studentId === input.studentId && replay.type === "archived" && replay.date === input.date &&
      replay.reason === input.reason.trim()
      ? { ok: true, value: state }
      : fail("event_id_conflict");
  }
  if (student.status !== "active" && student.status !== "inactive") return fail("student_not_archivable");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !input.reason.trim()) return fail("required_fields");
  const openEnrollments = state.enrollments.filter((row) =>
    row.studentId === student.id && row.tenant_id === state.tenantId && row.status === "active",
  );
  const activeAssignments = state.assignments.filter((row) =>
    row.studentId === student.id && row.tenant_id === state.tenantId && row.status === "active",
  );
  if (openEnrollments.some((row) => input.date < row.enrollmentDate) || activeAssignments.some((row) => input.date < row.startDate)) {
    return fail("invalid_exit_date");
  }

  const enrollments = state.enrollments.map((row) =>
    row.studentId === student.id && row.tenant_id === state.tenantId && row.status === "active"
      ? { ...row, status: "archived" as const, endDate: input.date }
      : row,
  );
  const assignments = state.assignments.map((row) =>
    row.studentId === student.id && row.tenant_id === state.tenantId && row.status === "active"
      ? { ...row, status: "removed" as const, endDate: input.date, reason: input.reason }
      : row,
  );
  const users = state.users.map((row) =>
    row.studentId === student.id && row.tenantId === state.tenantId ? { ...row, active: false } : row,
  );
  const event: MembershipEvent = {
    id: input.eventId,
    tenant_id: state.tenantId,
    studentId: student.id,
    type: "archived",
    date: input.date,
    reason: input.reason.trim(),
    previousStatus: student.status,
    newStatus: "archived",
    ...(input.approvedBy ? { approvedBy: input.approvedBy } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
  };
  return {
    ok: true,
    value: {
      ...state,
      students: state.students.map((row) => row.id === student.id ? { ...row, status: "archived" } : row),
      enrollments,
      assignments,
      users,
      events: [...state.events, event],
    },
  };
}

export function reactivateMember(
  state: MembershipState,
  input: {
    studentId: string;
    date: string;
    academicYearId: string;
    classId: string;
    divisionId?: string;
    levelId?: string;
    reason?: string;
    restoreAccount: boolean;
    eventId: string;
    enrollmentId: string;
  },
): MembershipResult<MembershipState> {
  const student = state.students.find((row) => row.id === input.studentId && row.tenantId === state.tenantId);
  if (!student) return fail("student_not_found");
  const replay = state.events.find((event) => event.id === input.eventId && event.tenant_id === state.tenantId);
  if (replay) {
    const enrollment = state.enrollments.find((row) => row.id === input.enrollmentId && row.tenant_id === state.tenantId);
    return replay.studentId === input.studentId && replay.type === "reactivated" && replay.date === input.date &&
      enrollment?.studentId === input.studentId && enrollment.academicYearId === input.academicYearId && enrollment.classId === input.classId
      ? { ok: true, value: state }
      : fail("event_id_conflict");
  }
  if (student.status !== "archived" && student.status !== "withdrawn") return fail("student_not_archived");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !input.academicYearId || !input.classId) return fail("required_fields");
  const exits = state.events
    .filter((row) => row.tenant_id === state.tenantId && row.studentId === student.id && row.type === "archived")
    .map((row) => row.date)
    .sort()
  const lastExitDate = exits[exits.length - 1];
  if (lastExitDate && input.date < lastExitDate) return fail("invalid_reactivation_date");
  const event: MembershipEvent = {
    id: input.eventId,
    tenant_id: state.tenantId,
    studentId: student.id,
    type: "reactivated",
    date: input.date,
    reason: input.reason?.trim() ?? "",
    previousStatus: student.status,
    newStatus: "active",
  };
  const enrollment: MembershipEnrollment = {
    id: input.enrollmentId,
    tenant_id: state.tenantId,
    studentId: student.id,
    academicYearId: input.academicYearId,
    classId: input.classId,
    enrollmentDate: input.date,
    status: "active",
    ...(input.divisionId ? { divisionId: input.divisionId } : {}),
    ...(input.levelId ? { levelId: input.levelId } : {}),
  };
  return {
    ok: true,
    value: {
      ...state,
      students: state.students.map((row) => row.id === student.id
        ? { ...row, status: "active", classId: input.classId }
        : row),
      enrollments: [...state.enrollments, enrollment],
      events: [...state.events, event],
      users: state.users.map((row) =>
        row.studentId === student.id && row.tenantId === state.tenantId
          ? { ...row, active: input.restoreAccount }
          : row,
      ),
    },
  };
}
