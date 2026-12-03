import { describe, expect, it } from "vitest";
import { archiveMember, reactivateMember, type MembershipState } from "@/features/membership/services/membershipService";
import { assignLeader, endLeadershipAssignment, transferLeadershipAssignment, type LeadershipState } from "@/features/leadership/services/leadershipService";
import { tenantSeedData } from "@/stores/db";
import type { Student, User } from "@/types/models";
import type { LeadershipAssignment, LeadershipPolicy, LeadershipPosition } from "@/features/leadership/types/leadership.types";
import type { MembershipEnrollment } from "@/features/membership/types/membership.types";

const tenantId = "school-alpha";
const student: Student = {
  id: "student-1",
  personId: "person-1",
  code: "SS-001",
  tenantId,
  schoolSlug: "alpha",
  fullName: "ሚካኤል ተስፋዬ",
  firstName: "ሚካኤል",
  lastName: "ተስፋዬ",
  christianName: "ገብረ ሚካኤል",
  gender: "M",
  birthDate: "2014-01-01",
  phone: "",
  address: "",
  guardianName: "",
  guardianPhone: "",
  guardianRelation: "",
  photoConsent: false,
  classId: "class-1",
  status: "active",
  joinDate: "2025-01-01",
  notes: "",
  enrollments: [{ academicYearId: "year-1", classId: "class-1", status: "enrolled" }],
};
const enrollment: MembershipEnrollment = {
  id: "enrollment-1",
  tenant_id: tenantId,
  studentId: student.id,
  academicYearId: "year-1",
  classId: "class-1",
  enrollmentDate: "2025-01-01",
  status: "active",
};
const positions: LeadershipPosition[] = [
  { id: "position-a", tenant_id: tenantId, departmentId: "department-a", name: "Սեկցիա A", active: true, studentRequired: true },
  { id: "position-b", tenant_id: tenantId, departmentId: "department-b", name: "Սեկցիա B", active: true, studentRequired: true },
];
const policy: LeadershipPolicy = {
  id: "policy-1",
  tenant_id: tenantId,
  allowMultipleAssignments: true,
  maxActiveAssignments: 2,
  allowSameDepartmentMultiple: false,
  incompatiblePositionPairs: [],
  isActive: true,
};
const activeAssignment: LeadershipAssignment = {
  id: "assignment-1",
  tenant_id: tenantId,
  studentId: student.id,
  departmentId: "department-a",
  positionId: "position-a",
  startDate: "2025-01-01",
  status: "active",
};
const account: User = {
  id: "user-1",
  username: "student1",
  fullName: student.fullName,
  email: "",
  phone: "",
  role: "student",
  studentId: student.id,
  active: true,
  failedLogins: 0,
  tenantId,
  schoolSlug: "alpha",
  createdAt: "2025-01-01",
};
const membershipState = (patch: Partial<MembershipState> = {}): MembershipState => ({
  tenantId,
  students: [student],
  enrollments: [enrollment],
  events: [],
  assignments: [activeAssignment],
  users: [account],
  ...patch,
});
const leadershipState = (patch: Partial<LeadershipState> = {}): LeadershipState => ({
  tenantId,
  students: [student],
  enrollments: [enrollment],
  positions,
  policies: [policy],
  assignments: [activeAssignment],
  ...patch,
});

describe("student membership lifecycle", () => {
  it("archives without deleting history, closes active enrollments and roles, and restricts account access", () => {
    const result = archiveMember(membershipState(), {
      studentId: student.id, date: "2025-12-01", reason: "Տեղափոխություն", approvedBy: "manager", eventId: "exit-1",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.students[0]?.status).toBe("archived");
    expect(result.value.enrollments[0]).toMatchObject({ status: "archived", endDate: "2025-12-01" });
    expect(result.value.assignments[0]).toMatchObject({ status: "removed", endDate: "2025-12-01", reason: "Տեղափոխություն" });
    expect(result.value.users[0]?.active).toBe(false);
    expect(result.value.events[0]).toMatchObject({ type: "archived", previousStatus: "active", newStatus: "archived" });
  });

  it("treats a replayed exit event as idempotent", () => {
    const first = archiveMember(membershipState(), {
      studentId: student.id, date: "2025-12-01", reason: "Տեղափոխություն", eventId: "exit-replay",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const replay = archiveMember(first.value, {
      studentId: student.id, date: "2025-12-01", reason: "Տեղափոխություն", eventId: "exit-replay",
    });
    expect(replay).toEqual({ ok: true, value: first.value });
  });

  it("reactivates the same student and person with a new enrollment, preserving history without restoring roles", () => {
    const archivedStudent = { ...student, status: "archived" as const };
    const oldEnrollment = { ...enrollment, status: "archived" as const, endDate: "2025-12-01" };
    const result = reactivateMember(membershipState({
      students: [archivedStudent],
      enrollments: [oldEnrollment],
      assignments: [{ ...activeAssignment, status: "removed", endDate: "2025-12-01" }],
      events: [{ id: "exit-1", tenant_id: tenantId, studentId: student.id, type: "archived", date: "2025-12-01", reason: "Տեղափոխություն" }],
      users: [{ ...account, active: false }],
    }), {
      studentId: student.id, date: "2026-01-01", academicYearId: "year-2", classId: "class-2",
      reason: "Վերադարձ", restoreAccount: true, eventId: "return-1", enrollmentId: "enrollment-2",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.students[0]).toMatchObject({ id: student.id, personId: student.personId, code: student.code, status: "active" });
    expect(result.value.enrollments).toHaveLength(2);
    expect(result.value.enrollments[0]).toEqual(oldEnrollment);
    expect(result.value.enrollments[1]).toMatchObject({ id: "enrollment-2", status: "active", academicYearId: "year-2" });
    expect(result.value.assignments).toHaveLength(1);
    expect(result.value.assignments[0]?.status).toBe("removed");
    expect(result.value.users[0]?.active).toBe(true);
  });

  it("rejects cross-tenant exit operations", () => {
    const result = archiveMember(membershipState({ students: [{ ...student, tenantId: "school-beta" }] }), {
      studentId: student.id, date: "2025-12-01", reason: "Տեղափոխություն", eventId: "foreign-exit",
    });
    expect(result).toEqual({ ok: false, error: "student_not_found" });
  });
});

describe("student leadership rules", () => {
  it("allows an active enrolled student to lead without changing student status", () => {
    const result = assignLeader(leadershipState(), {
      id: "assignment-2", studentId: student.id, departmentId: "department-b", positionId: "position-b", startDate: "2025-03-01",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.filter((row) => row.status === "active")).toHaveLength(2);
    expect(student.status).toBe("active");
  });

  it("enforces multiple-assignment policy and active enrollment", () => {
    const noMultiple = { ...policy, allowMultipleAssignments: false };
    const rejected = assignLeader(leadershipState({ policies: [noMultiple] }), {
      id: "assignment-2", studentId: student.id, departmentId: "department-b", positionId: "position-b", startDate: "2025-03-01",
    });
    expect(rejected).toEqual({ ok: false, error: "multiple_assignments_forbidden" });
    const noEnrollment = assignLeader(leadershipState({ enrollments: [] }), {
      id: "assignment-2", studentId: student.id, departmentId: "department-b", positionId: "position-b", startDate: "2025-03-01",
    });
    expect(noEnrollment).toEqual({ ok: false, error: "active_enrollment_required" });
  });

  it("transfers atomically, retaining both the ended assignment and its replacement", () => {
    const result = transferLeadershipAssignment(leadershipState({ policies: [{ ...policy, allowMultipleAssignments: false, maxActiveAssignments: 1 }] }), activeAssignment.id, {
      id: "assignment-2", studentId: student.id, departmentId: "department-b", positionId: "position-b",
      transferDate: "2025-06-01", appointmentMethod: "election",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(2);
    expect(result.value.find((row) => row.id === activeAssignment.id)).toMatchObject({ status: "transferred", endDate: "2025-06-01", transferredToId: "assignment-2" });
    expect(result.value.find((row) => row.id === "assignment-2")).toMatchObject({ status: "active", startDate: "2025-06-01" });
    expect(transferLeadershipAssignment({ ...leadershipState(), assignments: result.value }, activeAssignment.id, {
      id: "assignment-2", studentId: student.id, departmentId: "department-b", positionId: "position-b",
      transferDate: "2025-06-01", appointmentMethod: "election",
    })).toEqual({ ok: true, value: result.value });
    const failed = transferLeadershipAssignment(leadershipState(), activeAssignment.id, {
      id: "assignment-invalid", studentId: student.id, departmentId: "department-x", positionId: "missing",
      transferDate: "2025-06-01",
    });
    expect(failed).toEqual({ ok: false, error: "invalid_position" });
    expect(activeAssignment.status).toBe("active");
  });

  it("ends leadership while leaving student membership untouched", () => {
    const state = leadershipState();
    const result = endLeadershipAssignment(state, activeAssignment.id, {
      endDate: "2025-12-01", status: "completed", reason: "Ժամկետի ավարտ",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value[0]).toMatchObject({ status: "completed", endDate: "2025-12-01" });
    expect(state.students[0]?.status).toBe("active");
    expect(state.enrollments[0]?.status).toBe("active");
  });

  it("rejects a teacher or other person who has no student membership", () => {
    const result = assignLeader(leadershipState({ students: [], enrollments: [] }), {
      id: "external-teacher", studentId: "teacher-external", departmentId: "department-a",
      positionId: "position-a", startDate: "2025-03-01",
    });
    expect(result).toEqual({ ok: false, error: "student_not_found" });
  });

  it("keeps the sample lifecycle seed per tenant and gives each school a policy", () => {
    const demo = tenantSeedData({ id: "school-baja", slug: "baja", schoolName: "Բագա" });
    const fresh = tenantSeedData({ id: "school-fresh", slug: "fresh", schoolName: "Նոր դպրոց" });
    expect(demo.students.some((row) => row.id === "sample-membership-archived" && row.tenantId === "school-baja")).toBe(true);
    expect(demo.students.some((row) => row.id === "sample-membership-returning" && row.personId)).toBe(true);
    expect(demo.leadershipAssignments.every((row) => row.tenant_id === "school-baja")).toBe(true);
    expect(fresh.students).toHaveLength(0);
    expect(fresh.leadershipPolicies).toHaveLength(1);
    expect(fresh.leadershipPolicies[0]?.tenant_id).toBe("school-fresh");
    expect(fresh.leadershipAssignments).toEqual([]);
  });
});
