import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MembershipLifecycle } from "@/components/membership/MembershipLifecycle";
import { t } from "@/i18n";
import { community as c } from "@/i18n/am/community";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { submitOrQueue, useSyncQueue } from "@/lib/sync-queue";
import { useTenant } from "@/stores/tenant";
import type { User } from "@/types/models";

vi.mock("@/hooks/use-scoped-path", () => ({ useScopedPath: () => (path: string) => path }));

const ml = t.membershipLeadership;
const school = useTenant.getState().getSchool("baja")!;
const chair: User = {
  id: "sync-chair", username: "chair", fullName: "ሰብሳቢ", email: "", phone: "", role: "school_manager",
  active: true, failedLogins: 0, tenantId: school.id, schoolSlug: school.slug, createdAt: "2026-01-01",
};
let studentId = ""; let deptA = ""; let deptB = "";
const addLabel = `${c.members} — ${c.add}`;

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  useSyncQueue.getState().reset();
  useDb.getState().activateTenant(school);
  const db = useDb.getState();
  const student = db.students.find((row) => row.status === "active")!;
  const departments = db.departments.filter((row) => !row.tenant_id || row.tenant_id === school.id);
  studentId = student.id; deptA = departments[0]!.id; deptB = departments[1]!.id;
  useDb.setState({
    users: [...db.users.filter((row) => row.id !== chair.id), chair],
    leadershipPositions: [
      { id: "sync-pos-a", tenant_id: school.id, departmentId: deptA, name: "ሰብሳቢ", active: true, studentRequired: true },
      { id: "sync-pos-b", tenant_id: school.id, departmentId: deptB, name: "ጸሐፊ", active: true, studentRequired: true },
    ],
    leadershipPolicies: [{ id: "sync-policy", tenant_id: school.id, allowMultipleAssignments: true, maxActiveAssignments: 4, allowSameDepartmentMultiple: true, incompatiblePositionPairs: [], isActive: true }],
    leadershipAssignments: [],
    membershipEnrollments: [{ id: "sync-enr", tenant_id: school.id, studentId, academicYearId: db.academicYears.find((y) => y.status === "active")?.id ?? "", classId: student.classId, enrollmentDate: "2026-01-01", status: "active" }],
  });
  useAuth.getState().setSession(chair.id, "sync-test", school.slug);
});

afterEach(() => { cleanup(); useSyncQueue.getState().reset(); });

async function assign() {
  const result = await submitOrQueue({ kind: "leadership_assign", data: {
    id: "sync-assignment", studentId, departmentId: deptA, positionId: "sync-pos-a",
    startDate: "2026-01-01", appointmentMethod: "appointment", approvedBy: "", notes: "",
  } }, ml.assign);
  expect(result.ok).toBe(true);
}

describe("leadership ↔ departments sync", () => {
  it("lists a student assigned on the leadership page inside that department only", async () => {
    await assign();
    const name = useDb.getState().students.find((s) => s.id === studentId)!.fullName;
    render(<MembershipLifecycle mode="leadership" departmentId={deptA} addLabel={addLabel} />);
    expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    cleanup();
    render(<MembershipLifecycle mode="leadership" departmentId={deptB} addLabel={addLabel} />);
    expect(screen.queryByText(name)).not.toBeInTheDocument();
  });

  it("opens a row detail with end-assignment and no remove action", async () => {
    await assign();
    const name = useDb.getState().students.find((s) => s.id === studentId)!.fullName;
    render(<MembershipLifecycle mode="leadership" departmentId={deptA} addLabel={addLabel} />);
    fireEvent.click(screen.getAllByText(name)[0]!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: ml.endAssignment })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: c.remove })).not.toBeInTheDocument();
  });

  it("add members opens the leadership assign modal scoped to the department", async () => {
    render(<MembershipLifecycle mode="leadership" departmentId={deptA} addLabel={addLabel} />);
    fireEvent.click(screen.getByRole("button", { name: addLabel }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(ml.assign)).toBeInTheDocument();
    const select = within(dialog).getByLabelText(ml.department) as HTMLSelectElement;
    expect(select.value).toBe(deptA);
  });
});
