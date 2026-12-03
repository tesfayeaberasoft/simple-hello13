import type { Student } from "@/types/models";
import type { MembershipEnrollment } from "@/features/membership/types/membership.types";
import type {
  LeadershipAssignment,
  LeadershipEndInput,
  LeadershipPolicy,
  LeadershipPosition,
} from "../types/leadership.types";

export interface LeadershipState {
  tenantId: string;
  students: Student[];
  enrollments: MembershipEnrollment[];
  positions: LeadershipPosition[];
  policies: LeadershipPolicy[];
  assignments: LeadershipAssignment[];
}

export type LeadershipResult<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): LeadershipResult<never> => ({ ok: false, error });

export interface NewLeadershipAssignment {
  id: string;
  studentId: string;
  departmentId: string;
  positionId: string;
  startDate: string;
  expectedEndDate?: string;
  appointmentMethod?: "election" | "appointment" | "rotation";
  approvedBy?: string;
  notes?: string;
}

function activeForStudent(state: LeadershipState, studentId: string): LeadershipAssignment[] {
  return state.assignments.filter((row) =>
    row.tenant_id === state.tenantId && row.studentId === studentId && row.status === "active",
  );
}

export function assignLeader(
  state: LeadershipState,
  input: NewLeadershipAssignment,
): LeadershipResult<LeadershipAssignment[]> {
  const replay = state.assignments.find((row) => row.id === input.id && row.tenant_id === state.tenantId);
  if (replay) {
    return replay.studentId === input.studentId && replay.departmentId === input.departmentId &&
      replay.positionId === input.positionId && replay.startDate === input.startDate
      ? { ok: true, value: state.assignments }
      : fail("assignment_id_conflict");
  }
  const student = state.students.find((row) => row.id === input.studentId && row.tenantId === state.tenantId);
  if (!student) return fail("student_not_found");
  if (student.status !== "active" || !state.enrollments.some((row) =>
    row.tenant_id === state.tenantId && row.studentId === student.id && row.status === "active",
  )) return fail("active_enrollment_required");
  const position = state.positions.find((row) =>
    row.id === input.positionId && row.tenant_id === state.tenantId &&
    row.departmentId === input.departmentId && row.active && row.studentRequired,
  );
  if (!position) return fail("invalid_position");
  if (!input.startDate || (input.expectedEndDate && input.expectedEndDate < input.startDate)) {
    return fail("invalid_dates");
  }

  const policy = state.policies.find((row) => row.tenant_id === state.tenantId && row.isActive);
  const current = activeForStudent(state, student.id);
  if (policy) {
    if (!policy.allowMultipleAssignments && current.length > 0) return fail("multiple_assignments_forbidden");
    if (current.length >= policy.maxActiveAssignments) return fail("assignment_limit_reached");
    if (!policy.allowSameDepartmentMultiple && current.some((row) => row.departmentId === input.departmentId)) {
      return fail("same_department_forbidden");
    }
    if (policy.incompatiblePositionPairs.some(([left, right]) =>
      (left === input.positionId && current.some((row) => row.positionId === right)) ||
      (right === input.positionId && current.some((row) => row.positionId === left)),
    )) return fail("incompatible_positions");
  }
  const assignment: LeadershipAssignment = {
    ...input,
    tenant_id: state.tenantId,
    status: "active",
  };
  return { ok: true, value: [...state.assignments, assignment] };
}

export function endLeadershipAssignment(
  state: LeadershipState,
  assignmentId: string,
  input: LeadershipEndInput,
): LeadershipResult<LeadershipAssignment[]> {
  const assignment = state.assignments.find((row) =>
    row.id === assignmentId && row.tenant_id === state.tenantId && row.status === "active",
  );
  if (!assignment) {
    const ended = state.assignments.find((row) => row.id === assignmentId && row.tenant_id === state.tenantId);
    if (ended && ended.endDate === input.endDate && ended.status === input.status && ended.reason === input.reason.trim()) {
      return { ok: true, value: state.assignments };
    }
    return fail("assignment_not_found");
  }
  if (!input.endDate || !input.reason.trim() || input.endDate < assignment.startDate) return fail("invalid_end");
  return {
    ok: true,
    value: state.assignments.map((row) => row.id === assignmentId
      ? { ...row, ...input, reason: input.reason.trim() }
      : row),
  };
}

export function transferLeadershipAssignment(
  state: LeadershipState,
  assignmentId: string,
  input: Omit<NewLeadershipAssignment, "startDate"> & { transferDate: string },
): LeadershipResult<LeadershipAssignment[]> {
  const replay = state.assignments.find((row) => row.id === input.id && row.tenant_id === state.tenantId);
  if (replay) {
    const prior = state.assignments.find((row) => row.id === assignmentId && row.tenant_id === state.tenantId);
    return prior?.status === "transferred" && prior.transferredToId === input.id && prior.endDate === input.transferDate &&
      replay.studentId === input.studentId && replay.departmentId === input.departmentId && replay.positionId === input.positionId
      ? { ok: true, value: state.assignments }
      : fail("assignment_id_conflict");
  }
  const assignment = state.assignments.find((row) =>
    row.id === assignmentId && row.tenant_id === state.tenantId && row.status === "active",
  );
  if (!assignment || assignment.studentId !== input.studentId) return fail("assignment_not_found");
  if (!input.transferDate || input.transferDate < assignment.startDate) return fail("invalid_dates");
  const closed = state.assignments.map((row) => row.id === assignmentId
    ? { ...row, status: "transferred" as const, endDate: input.transferDate, transferredToId: input.id }
    : row);
  const next = assignLeader(
    { ...state, assignments: closed },
    { ...input, startDate: input.transferDate },
  );
  return next.ok ? next : fail(next.error);
}
