import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { MembershipLifecycle } from "@/components/membership/MembershipLifecycle";
import { MembershipPage } from "@/components/membership/MembershipPage";
import { AdminPage } from "@/components/admin/AdminPage";
import { DashboardPage } from "@/routes/_authenticated/dashboard";
import { t } from "@/i18n";
import { can } from "@/lib/permissions";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { useSyncQueue } from "@/lib/sync-queue";
import { useTenant } from "@/stores/tenant";
import type { User } from "@/types/models";
import type {
  LeadershipAssignment,
  LeadershipPolicy,
  LeadershipPosition,
} from "@/features/leadership/types/leadership.types";

const ml = t.membershipLeadership;
const school = useTenant.getState().getSchool("baja");
if (!school) throw new Error("Missing Baja fixture");
const schoolId = school.id;
const schoolSlug = school.slug;

const chair: User = {
  id: "access-chair",
  username: "chair",
  fullName: "ሰብሳቢ",
  email: "",
  phone: "",
  role: "school_manager",
  active: true,
  failedLogins: 0,
  tenantId: schoolId,
  schoolSlug,
  createdAt: "2026-01-01",
};
const membershipHead: User = {
  ...chair,
  id: "access-membership",
  role: "membership_head",
  fullName: "የአባላት ኃላፊ",
};

let positions: LeadershipPosition[];
let policy: LeadershipPolicy;
let assignment: LeadershipAssignment;
let studentId: string;

vi.mock("@/hooks/use-scoped-path", () => ({ useScopedPath: () => (path: string) => path }));

function signIn(user: User) {
  useDb.setState((state) => ({ users: [...state.users.filter((row) => row.id !== user.id), user] }));
  useAuth.getState().setSession(user.id, "access-test", schoolSlug);
}

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  useSyncQueue.getState().reset();
  useDb.getState().activateTenant(school);
  const db = useDb.getState();
  const student = db.students.find((row) => row.status === "active");
  const departments = db.departments.filter((row) => !row.tenant_id || row.tenant_id === school.id);
  if (!student || departments.length < 2)
    throw new Error("Missing active student or departments fixture");
  studentId = student.id;
  const leaderAccount: User = {
    id: "access-student-account",
    username: "access-student",
    fullName: student.fullName,
    email: "student@example.test",
    phone: student.phone,
    role: "student",
    studentId,
    active: true,
    failedLogins: 0,
    tenantId: school.id,
    schoolSlug,
    createdAt: "2026-01-01",
  };
  useDb.setState({
    users: [...db.users.filter((row) => row.studentId !== studentId), leaderAccount],
    students: db.students.map((row) => row.id === studentId ? { ...row, photoUrl: "https://example.test/leader.png" } : row),
  });
  positions = [
    {
      id: "access-position-one",
      tenant_id: school.id,
      departmentId: departments[0]!.id,
      name: "ሰብሳቢ",
      active: true,
      studentRequired: true,
    },
    {
      id: "access-position-two",
      tenant_id: school.id,
      departmentId: departments[1]!.id,
      name: "ጸሐፊ",
      active: true,
      studentRequired: true,
    },
  ];
  policy = {
    id: "access-policy",
    tenant_id: school.id,
    allowMultipleAssignments: true,
    maxActiveAssignments: 4,
    allowSameDepartmentMultiple: true,
    incompatiblePositionPairs: [],
    isActive: true,
  };
  assignment = {
    id: "access-assignment",
    tenant_id: school.id,
    studentId,
    departmentId: positions[0]!.departmentId,
    positionId: positions[0]!.id,
    startDate: "2026-01-01",
    status: "active",
  };
  useDb.setState({
    leadershipPositions: positions,
    leadershipPolicies: [policy],
    leadershipAssignments: [assignment],
    membershipEnrollments: [
      {
        id: "access-enrollment",
        tenant_id: school.id,
        studentId,
        academicYearId: db.academicYears.find((row) => row.status === "active")?.id ?? "",
        classId: student.classId,
        enrollmentDate: "2026-01-01",
        status: "active",
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useSyncQueue.getState().reset();
});

describe("leadership access separation", () => {
  it("omits leadership metrics, tabs, assignment controls, and policies from membership workspace", () => {
    signIn(membershipHead);
    render(<MembershipLifecycle mode="membership" />);

    expect(screen.queryByText(ml.activeLeaders)).not.toBeInTheDocument();
    expect(screen.queryByText(ml.positions)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: ml.tabs.leaders })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: ml.policies })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: ml.assign })).not.toBeInTheDocument();
  });

  it("ignores direct leadership and policy query tabs on the membership route", async () => {
    signIn(membershipHead);
    for (const search of ["leadership", "policies"]) {
      const root = createRootRoute();
      const route = createRoute({
        getParentRoute: () => root,
        path: "/membership",
        component: MembershipPage,
      });
      const router = createRouter({
        routeTree: root.addChildren([route]),
        history: createMemoryHistory({ initialEntries: [`/membership?tab=${search}`] }),
      });
      render(<RouterProvider router={router} />);

      expect(
        await screen.findByRole("heading", { name: t.phase2.deptNav.membership.home }),
      ).toBeInTheDocument();
      expect(screen.queryByText(ml.activeLeaders)).not.toBeInTheDocument();
      expect(screen.queryByText(ml.policies)).not.toBeInTheDocument();
      cleanup();
    }
  });

  it("blocks direct leadership workspace rendering and mutation by membership heads", () => {
    signIn(membershipHead);
    render(<MembershipLifecycle mode="leadership" />);

    expect(screen.getByRole("alert")).toHaveTextContent(t.shell.forbiddenBody);
    expect(screen.queryByText(ml.activeLeaders)).not.toBeInTheDocument();

    const before = useDb.getState();
    const assignmentInput = {
      id: "denied-assignment",
      studentId,
      departmentId: positions[1]!.departmentId,
      positionId: positions[1]!.id,
      startDate: "2026-02-01",
    };
    expect(before.assignStudentLeader(assignmentInput).ok).toBe(false);
    expect(
      before.transferStudentLeader(assignment.id, {
        id: "denied-transfer",
        studentId,
        departmentId: positions[1]!.departmentId,
        positionId: positions[1]!.id,
        transferDate: "2026-02-01",
      }).ok,
    ).toBe(false);
    expect(
      before.endStudentLeadership(assignment.id, {
        endDate: "2026-02-01",
        status: "completed",
        reason: "test",
      }).ok,
    ).toBe(false);
    expect(before.setLeaderAccountActive(studentId, false, "test").ok).toBe(false);
    expect(before.updateLeaderProfile(studentId, { fullName: "Changed", phone: "", email: "" }).ok).toBe(false);
    expect(before.resetLeaderPassword(studentId, "Temporary-123").ok).toBe(false);
    expect(before.saveLeadershipPolicy({ ...policy, maxActiveAssignments: 2 }).ok).toBe(false);
    expect(before.saveLeadershipPosition({ ...positions[0]!, name: "Updated" }).ok).toBe(false);
    expect(
      before.saveRoleHolder({
        studentId,
        roleTitle: "Leader",
        meetingsHeld: 0,
        meetingsAttended: 0,
        since: "2026-01-01",
      }).ok,
    ).toBe(false);
    expect(useDb.getState().leadershipAssignments).toEqual([assignment]);
    expect(useDb.getState().leadershipPolicies).toEqual([policy]);
    expect(useDb.getState().leadershipPositions).toEqual(positions);
  });

  it("gives the chairperson leadership tabs, statistics, assignment actions, and policy configuration", () => {
    signIn(chair);
    render(<MembershipLifecycle mode="leadership" />);

    expect(can("school_manager", "leadership.view")).toBe(true);
    expect(can("school_manager", "leadership.manage")).toBe(true);
    expect(screen.getByText(ml.activeLeaders)).toBeInTheDocument();
    expect(screen.getByText(ml.positions)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: ml.tabs.leaders })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: ml.policies })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: ml.assign })).toBeInTheDocument();
    const activeStudentName = useDb
      .getState()
      .students.find((row) => row.id === studentId)?.fullName;
    if (!activeStudentName) throw new Error("Missing active student name");
    const activeRow = screen
      .getAllByRole("row")
      .find((row) => row.textContent?.includes(activeStudentName ?? ""));
    if (!activeRow) throw new Error("Missing active leader row");
    fireEvent.click(activeRow);
    const dialog = screen.getByRole("dialog");
    const detail = within(dialog);
    expect(detail.getByRole("heading", { name: activeStudentName })).toBeInTheDocument();
    expect(dialog.querySelector('[data-photo-present="true"]')).toHaveClass("h-20", "w-20");
    expect(detail.getByRole("button", { name: t.admin.deactivate })).toBeInTheDocument();
    expect(detail.getByRole("button", { name: t.admin.resetPassword })).toBeInTheDocument();
    expect(detail.getByRole("button", { name: t.admin.editUser })).toBeInTheDocument();
    expect(detail.getByRole("button", { name: ml.transfer })).toBeInTheDocument();
    expect(detail.getByRole("button", { name: ml.endAssignment })).toBeInTheDocument();

    cleanup();
    render(<MembershipLifecycle mode="leadership" />);
    fireEvent.click(screen.getByRole("button", { name: ml.policies }));
    expect(screen.getByText(ml.maxAssignments)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: ml.addPosition })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.phase2.membership.edit })).toBeInTheDocument();

    const db = useDb.getState();
    expect(db.saveLeadershipPolicy({ ...policy, maxActiveAssignments: 3 }).ok).toBe(true);
    expect(db.saveLeadershipPosition({ ...positions[0]!, name: "የተሻሻለ ሰብሳቢ" }).ok).toBe(true);
    expect(
      db.assignStudentLeader({
        id: "chair-new-assignment",
        studentId,
        departmentId: positions[1]!.departmentId,
        positionId: positions[1]!.id,
        startDate: "2026-02-01",
      }).ok,
    ).toBe(true);
    expect(
      db.transferStudentLeader(assignment.id, {
        id: "chair-transfer",
        studentId,
        departmentId: positions[1]!.departmentId,
        positionId: positions[1]!.id,
        transferDate: "2026-03-01",
      }).ok,
    ).toBe(true);
    expect(
      db.endStudentLeadership("chair-transfer", {
        endDate: "2026-04-01",
        status: "completed",
        reason: "Term completed",
      }).ok,
    ).toBe(true);
  });

  it("removes staff user creation from the dashboard and users tab from administration", () => {
    signIn(chair);
    const root = createRootRoute();
    const route = createRoute({ getParentRoute: () => root, path: "/", component: DashboardPage });
    const router = createRouter({ routeTree: root.addChildren([route]), history: createMemoryHistory({ initialEntries: ["/"] }) });
    const dashboard = render(<RouterProvider router={router} />);
    expect(screen.queryByRole("button", { name: t.dashboard.qa.user })).not.toBeInTheDocument();

    dashboard.unmount();
    render(<AdminPage />);
    expect(screen.queryByText(t.admin.users)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t.admin.users })).not.toBeInTheDocument();
  });

  it("shows የመምህርነቴ ገጽ on an assigned student's dashboard and opens teaching mode", async () => {
    const student = useDb.getState().users.find((row) => row.id === "access-student-account")!;
    useDb.setState({
      teachers: [{
        id: "dashboard-student-teacher", tenant_id: schoolId, code: "መም-001", fullName: student.fullName,
        phone: student.phone, gender: "M", status: "active", classIds: [], userId: student.id,
        studentId: student.studentId!, joinDate: "2026-01-01",
      }],
    });
    signIn(student);
    const root = createRootRoute();
    const route = createRoute({ getParentRoute: () => root, path: "/", component: DashboardPage });
    const router = createRouter({ routeTree: root.addChildren([route]), history: createMemoryHistory({ initialEntries: ["/"] }) });
    render(<RouterProvider router={router} />);
    const action = await screen.findByTestId("dashboard-teacher-page");
    expect(action).toHaveTextContent("የመምህርነቴ ገጽ");
    expect(action).toHaveAttribute("href", "/education?mode=teacher");
  });

  it("requires a reason and confirmation before suspending a leader account, then queues the tenant-scoped change", async () => {
    signIn(chair);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<MembershipLifecycle mode="leadership" />);
    const activeStudentName = useDb.getState().students.find((row) => row.id === studentId)?.fullName;
    if (!activeStudentName) throw new Error("Missing active student name");
    const activeRow = screen.getAllByRole("row").find((row) => row.textContent?.includes(activeStudentName ?? ""));
    if (!activeRow) throw new Error("Missing active leader row");
    fireEvent.click(activeRow);
    const detail = within(screen.getByRole("dialog"));
    fireEvent.click(detail.getByRole("button", { name: t.admin.deactivate }));
    const child = within(screen.getByTestId("leader-action-dialog"));
    expect(screen.getByTestId("leader-detail-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("leader-action-dialog")).toHaveClass("z-[61]");
    fireEvent.change(child.getByRole("textbox", { name: ml.reason }), { target: { value: "የሥራ ጊዜያዊ ማቆም" } });
    expect(useDb.getState().users.find((row) => row.id === "access-student-account")?.active).toBe(true);
    fireEvent.click(child.getByRole("button", { name: t.admin.deactivate }));

    await waitFor(() => expect(useSyncQueue.getState().items[0]).toMatchObject({
      kind: "leadership_account_status",
      tenant_id: school.id,
      school_slug: school.slug,
      payload: { kind: "leadership_account_status", data: { studentId, active: false, reason: "የሥራ ጊዜያዊ ማቆም" } },
    }));
    expect(useDb.getState().users.find((row) => row.id === "access-student-account")?.active).toBe(false);
    expect(useDb.getState().students.find((row) => row.id === studentId)?.status).toBe("active");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: activeStudentName })).toBeInTheDocument();
  });

  it("ends an assignment with a reason while preserving the student's active membership", async () => {
    signIn(chair);
    render(<MembershipLifecycle mode="leadership" />);
    const activeStudentName = useDb.getState().students.find((row) => row.id === studentId)?.fullName;
    if (!activeStudentName) throw new Error("Missing active student name");
    const activeRow = screen.getAllByRole("row").find((row) => row.textContent?.includes(activeStudentName ?? ""));
    if (!activeRow) throw new Error("Missing active leader row");
    fireEvent.click(activeRow);
    const detail = within(screen.getByRole("dialog"));
    fireEvent.click(detail.getByRole("button", { name: ml.endAssignment }));
    const child = within(screen.getByTestId("leader-action-dialog"));
    fireEvent.change(child.getByRole("textbox", { name: ml.reason }), { target: { value: "የሹመት ጊዜ ተጠናቋል" } });
    fireEvent.click(child.getByRole("button", { name: ml.endAssignment }));

    await waitFor(() => expect(useDb.getState().leadershipAssignments.find((row) => row.id === assignment.id)?.status).toBe("completed"));
    expect(useDb.getState().leadershipAssignments.find((row) => row.id === assignment.id)?.reason).toBe("የሹመት ጊዜ ተጠናቋል");
    expect(useDb.getState().students.find((row) => row.id === studentId)?.status).toBe("active");
    expect(screen.getByTestId("leader-detail-dialog")).toBeInTheDocument();
    expect(screen.queryByTestId("leader-action-dialog")).not.toBeInTheDocument();
  });

  it("edits the linked leader profile and resets its password through the tenant queue", async () => {
    signIn(chair);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<MembershipLifecycle mode="leadership" />);
    const activeStudentName = useDb.getState().students.find((row) => row.id === studentId)?.fullName;
    if (!activeStudentName) throw new Error("Missing active student name");
    const activeRow = screen.getAllByRole("row").find((row) => row.textContent?.includes(activeStudentName ?? ""));
    if (!activeRow) throw new Error("Missing active leader row");
    fireEvent.click(activeRow);
    const detail = within(screen.getByRole("dialog"));
    fireEvent.click(detail.getByRole("button", { name: t.admin.editUser }));
    const edit = within(screen.getByTestId("leader-action-dialog"));
    fireEvent.change(edit.getByRole("textbox", { name: t.labels.fullName }), { target: { value: "አዲስ ሙሉ ስም" } });
    fireEvent.click(edit.getByRole("button", { name: t.actions.save }));
    await waitFor(() => expect(useDb.getState().students.find((row) => row.id === studentId)?.fullName).toBe("አዲስ ሙሉ ስም"));
    expect(useDb.getState().users.find((row) => row.id === "access-student-account")?.fullName).toBe("አዲስ ሙሉ ስም");
    expect(screen.getByTestId("leader-detail-dialog")).toBeInTheDocument();
    expect(useSyncQueue.getState().items[0]).toMatchObject({
      kind: "leadership_profile_update",
      tenant_id: school.id,
      school_slug: school.slug,
    });

    fireEvent.click(detail.getByRole("button", { name: t.admin.resetPassword }));
    const password = within(screen.getByTestId("leader-action-dialog"));
    fireEvent.click(password.getByRole("button", { name: t.actions.confirm }));
    await waitFor(() => expect(useSyncQueue.getState().items.some((item) => item.kind === "leadership_password_reset")).toBe(true));
    const resetItem = useSyncQueue.getState().items.find((item) => item.kind === "leadership_password_reset");
    expect(resetItem).toMatchObject({ tenant_id: school.id, school_slug: school.slug });
    expect(useDb.getState().users.find((row) => row.id === "access-student-account")?.mustChangePassword).toBe(true);
    expect(password.getByRole("status")).toHaveTextContent(t.admin.tempPassword);
    expect(screen.getByTestId("leader-detail-dialog")).toBeInTheDocument();
    const auditCount = useDb.getState().auditLogs.length;
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    await expect(useSyncQueue.getState().syncNow()).resolves.toEqual({ synced: 2, failed: 0 });
    expect(useDb.getState().auditLogs).toHaveLength(auditCount);
  });

  it("opens each leader action in an elevated child dialog and keeps the detail dialog mounted", () => {
    signIn(chair);
    render(<MembershipLifecycle mode="leadership" />);
    const activeStudentName = useDb.getState().students.find((row) => row.id === studentId)?.fullName;
    if (!activeStudentName) throw new Error("Missing active student name");
    const activeRow = screen.getAllByRole("row").find((row) => row.textContent?.includes(activeStudentName ?? ""));
    if (!activeRow) throw new Error("Missing active leader row");
    fireEvent.click(activeRow);
    expect(screen.getByTestId("leader-detail-dialog")).toHaveClass("max-h-[90vh]", "w-[calc(100%-2rem)]", "max-w-lg", "sm:max-w-3xl", "overflow-hidden");

    const actions = [
      t.admin.deactivate,
      t.admin.resetPassword,
      t.admin.editUser,
      ml.transfer,
      ml.endAssignment,
    ];
    for (const label of actions) {
      const parent = within(screen.getByTestId("leader-detail-dialog"));
      fireEvent.click(parent.getByRole("button", { name: label }));
      const child = within(screen.getByTestId("leader-action-dialog"));
      expect(screen.getByTestId("leader-action-dialog")).toHaveClass("max-h-[90vh]", "w-[calc(100%-2rem)]", "max-w-lg", "sm:max-w-2xl", "overflow-hidden", "z-[61]");
      expect(screen.getByTestId("leader-detail-dialog")).toHaveTextContent(activeStudentName);
      if (label === t.admin.deactivate) {
        fireEvent.keyDown(screen.getByTestId("leader-action-dialog"), { key: "Escape" });
      } else {
        fireEvent.click(child.getByRole("button", { name: t.actions.cancel }));
      }
      expect(screen.queryByTestId("leader-action-dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { name: activeStudentName })).toBeInTheDocument();
    }
  });

  it("cancels ending a leadership assignment on mobile without revoking access", () => {
    const previousWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    signIn(chair);
    const { unmount } = render(<MembershipLifecycle mode="leadership" />);
    const activeStudentName = useDb.getState().students.find((row) => row.id === studentId)?.fullName;
    if (!activeStudentName) throw new Error("Missing active student name");
    const activeRow = screen.getAllByRole("row").find((row) => row.textContent?.includes(activeStudentName));
    if (!activeRow) throw new Error("Missing active leader row");
    fireEvent.click(activeRow);

    const parent = screen.getByTestId("leader-detail-dialog");
    fireEvent.click(within(parent).getByRole("button", { name: ml.endAssignment }));
    const child = screen.getByTestId("leader-action-dialog");
    fireEvent.click(within(child).getByRole("button", { name: t.actions.cancel }));
    expect(screen.queryByTestId("leader-action-dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: activeStudentName })).toBeInTheDocument();
    expect(useDb.getState().leadershipAssignments.find((row) => row.id === assignment.id))
      .toMatchObject({ status: "active", studentId });
    expect(useSyncQueue.getState().items).toHaveLength(0);

    unmount();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: previousWidth });
  });
});
