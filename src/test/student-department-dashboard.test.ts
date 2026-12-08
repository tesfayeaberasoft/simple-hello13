import { describe, expect, it } from "vitest";
import {
  activeAssignments, assignmentFor, assignmentHistory, assignmentPermissions, departmentRecords, departmentSections, endAssignment,
} from "@/lib/rules/leadership-assignments";
import { leadershipNavFor, navFor, workspaceNavFor, workspacePrimaryNavFor } from "@/components/layout/nav-config";
import { homeRouteForRole, legacyAuthedRedirectTarget } from "@/lib/rules/tenant-routing";
import { t } from "@/i18n";
import type { Announcement, Department, DepartmentMember, RoleHolder, Task } from "@/types/models";

const TENANT = "school-alpha", TODAY = "2026-12-03";
const dept = (id: string, standardKey: string): Department => ({ id, standardKey, tenant_id: TENANT, name: id, description: "", leaderName: "", color: "", icon: "" });
const DEPTS = [dept("d-member", "membership"), dept("d-finance", "finance")];
const hold = (id: string, departmentId: string, extra: Partial<RoleHolder> = {}): RoleHolder => ({
  id, tenant_id: TENANT, studentId: "st-1", departmentId, roleTitle: "ኃላፊ", meetingsHeld: 0, meetingsAttended: 0, since: "2026-09-11", ...extra,
});
const sections = (h: RoleHolder | undefined) => leadershipNavFor(h, DEPTS);

describe("student and department dashboards", () => {
  it("1. an ordinary student lands on the student dashboard and has no department access", () => {
    expect(homeRouteForRole("student")).toBe("/$schoolSlug/dashboard");
    expect(activeAssignments([], "st-1", TENANT, TODAY)).toEqual([]);
    expect(assignmentFor([], "st-1", TENANT, TODAY, "d-member")).toBeUndefined();
    expect(sections(undefined)).toEqual([]);
    expect(navFor("student").some((n) => n.group === "department")).toBe(false);
  });

  it("2. a student who becomes a head keeps the student home and gains only that department", () => {
    const holders = [hold("a1", "d-member")];
    expect(homeRouteForRole("student")).toBe("/$schoolSlug/dashboard");
    const mine = assignmentFor(holders, "st-1", TENANT, TODAY);
    expect(mine?.departmentId).toBe("d-member");
    expect(assignmentFor(holders, "st-1", TENANT, TODAY, "d-finance")).toBeUndefined();
    expect(assignmentPermissions(mine, DEPTS)).toContain("membership.view");
    expect(assignmentPermissions(mine, DEPTS)).not.toContain("finance.view");
    const nav = sections(mine);
    expect(nav.map((n) => n.label)).toContain(t.studentLeadership.nav.overview);
    expect(nav.filter((n) => n.key !== "ld-historical").every((n) => n.to === "/department" && n.dept === "d-member" && n.group === "department")).toBe(true);
    expect(nav.find((n) => n.key === "ld-historical")).toMatchObject({ to: "/history", label: t.history.title, group: "department" });
    expect(t.nav.groups.department).toBe("የክፍል አስተዳደር");
    expect(t.studentLeadership.openDepartment).toBe("የክፍሌን ዳሽቦርድ ክፈት");
    expect(t.studentLeadership.backToStudent).toBe("ወደ ተማሪ ዳሽቦርድ ተመለስ");
  });

  it("3. a transfer ends the old assignment in history and opens only the new department", () => {
    const old = endAssignment(hold("a1", "d-member"), "transferred", "2026-11-30");
    const holders = [old, hold("a2", "d-finance", { since: "2026-12-01" })];
    expect(activeAssignments(holders, "st-1", TENANT, TODAY).map((h) => h.departmentId)).toEqual(["d-finance"]);
    expect(assignmentFor(holders, "st-1", TENANT, TODAY, "d-member")).toBeUndefined();
    expect(assignmentPermissions(assignmentFor(holders, "st-1", TENANT, TODAY), DEPTS)).toContain("finance.view");
    expect(assignmentHistory(holders, "st-1", TENANT).map((h) => h.status ?? "active")).toEqual(["active", "transferred"]);
  });

  it("4. an ended term removes department access but keeps the record", () => {
    const holders = [endAssignment(hold("a1", "d-member"), "completed", "2026-12-01")];
    expect(activeAssignments(holders, "st-1", TENANT, TODAY)).toEqual([]);
    expect(sections(assignmentFor(holders, "st-1", TENANT, TODAY))).toEqual([]);
    expect(assignmentHistory(holders, "st-1", TENANT)).toHaveLength(1);
    // A term whose end date has passed stops granting access even before it is closed.
    expect(activeAssignments([hold("a3", "d-member", { endDate: "2026-12-02" })], "st-1", TENANT, TODAY)).toEqual([]);
  });

  it("5. several positions follow the school policy and never mix department data", () => {
    const holders = [hold("a1", "d-member"), hold("a2", "d-finance", { since: "2026-10-01" }), hold("x", "d-finance", { tenant_id: "school-beta" })];
    expect(activeAssignments(holders, "st-1", TENANT, TODAY).map((h) => h.id)).toEqual(["a2", "a1"]);
    expect(activeAssignments(holders, "st-1", TENANT, TODAY, { allowMultiple: false }).map((h) => h.id)).toEqual(["a2"]);
    const task = (id: string, departmentId: string): Task => ({ id, title: id, description: "", assigneeName: "", departmentId, dueDate: TODAY, status: "Pending", priority: "normal", createdAt: TODAY });
    const member = (id: string, departmentId: string): DepartmentMember => ({ id, departmentId, name: id, roleTitle: "", phone: "", joinedDate: TODAY });
    const note = (id: string, departmentId: string, tenant_id = TENANT): Announcement => ({ id, tenant_id, title: id, body: "", priority: "normal", targetType: "department", targetIds: [departmentId], authorId: "u", authorName: "", createdAt: TODAY, readBy: [] });
    const data = departmentRecords("d-finance", TENANT, TODAY, {
      members: [member("m1", "d-member"), member("m2", "d-finance")], holders,
      tasks: [task("t1", "d-member"), task("t2", "d-finance")],
      announcements: [note("n1", "d-member"), note("n2", "d-finance"), note("n3", "d-finance", "school-beta")],
    });
    expect(data.members.map((m) => m.id)).toEqual(["m2"]);
    expect(data.tasks.map((x) => x.id)).toEqual(["t2"]);
    expect(data.updates.map((a) => a.id)).toEqual(["n2"]);
    expect(data.leaders.map((h) => h.id)).toEqual(["a2"]);
  });

  it("keeps the school address on the department dashboard and hides reports without the permission", () => {
    const session = { userId: "u", token: "tk", tenantSlug: "alpha" };
    expect(legacyAuthedRedirectTarget("/department", session, () => true).target).toEqual({ to: "/$schoolSlug/department", params: { schoolSlug: "alpha" } });
    expect(departmentSections(["membership.view"])).not.toContain("reports");
    expect(departmentSections([])).toEqual([]);
  });

  it("keeps every department management menu hidden in the student view before the dashboard is opened", () => {
    const assignment = hold("a1", "d-member");
    const items = workspaceNavFor("student", false, assignment, DEPTS, TODAY);
    const primary = workspacePrimaryNavFor("student", false, assignment, DEPTS, TODAY);

    expect(items).toEqual(navFor("student"));
    expect(items.some((item) => item.group === "department" || item.label === t.studentLeadership.nav.overview)).toBe(false);
    expect(primary.some((item) => item.group === "department" || item.key.startsWith("ld-"))).toBe(false);
    expect(items.map((item) => item.label)).toContain(t.nav.dashboard);
  });

  it("shows department menus after opening the department dashboard and hides them again on return", () => {
    const assignment = hold("a1", "d-member");
    const departmentItems = workspaceNavFor("student", true, assignment, DEPTS, TODAY);
    const departmentPrimary = workspacePrimaryNavFor("student", true, assignment, DEPTS, TODAY);

    expect(departmentItems.some((item) => item.group === "department")).toBe(true);
    expect(departmentItems.map((item) => item.label)).toContain(t.studentLeadership.backToStudent);
    expect(departmentPrimary.map((item) => item.label)).toContain(t.studentLeadership.backToStudent);
    expect(departmentItems.some((item) => item.key === "attendance" && item.group !== "department")).toBe(false);

    const returnedItems = workspaceNavFor("student", false, assignment, DEPTS, TODAY);
    expect(returnedItems).toEqual(navFor("student"));
    expect(returnedItems.some((item) => item.group === "department" || item.key.startsWith("ld-"))).toBe(false);
  });
});
