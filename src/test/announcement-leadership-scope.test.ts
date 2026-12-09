import { describe, expect, it } from "vitest";
import { announcementInWorkspace } from "@/lib/rules/announcements";
import type { Announcement, User } from "@/types/models";

const user = { id: "u1", role: "student", studentId: "s1", tenantId: "t1", schoolSlug: "baja" } as User;
const leadership = { departmentIds: ["d1"], roles: ["finance_head" as User["role"]] };
const ann = (targetIds: string[]) => ({ id: "a", tenant_id: "t1", schoolSlug: "baja", targetType: "role", targetIds, authorId: "other", readBy: [] }) as unknown as Announcement;

describe("leadership announcement scope", () => {
  it("hides student-targeted role announcements from the leadership view", () => {
    expect(announcementInWorkspace(ann(["student"]), user, [], [], "t1", "baja", leadership, "leadership")).toBe(false);
    expect(announcementInWorkspace(ann(["student", "finance_head"]), user, [], [], "t1", "baja", leadership, "leadership")).toBe(false);
  });
  it("keeps them in the student inbox and leader-role ones in leadership", () => {
    expect(announcementInWorkspace(ann(["student"]), user, [], [], "t1", "baja", leadership, "student")).toBe(true);
    expect(announcementInWorkspace(ann(["finance_head"]), user, [], [], "t1", "baja", leadership, "leadership")).toBe(true);
    expect(announcementInWorkspace(ann(["finance_head"]), user, [], [], "t2", "x", leadership, "leadership")).toBe(false);
  });
  it("allows leadership messages in the student inbox only for the receive-only fallback", () => {
    expect(announcementInWorkspace(ann(["finance_head"]), user, [], [], "t1", "baja", leadership, "student")).toBe(false);
    expect(announcementInWorkspace(ann(["finance_head"]), user, [], [], "t1", "baja", leadership, "student", true)).toBe(true);
    expect(announcementInWorkspace(ann(["finance_head"]), user, [], [], "t2", "x", leadership, "student", true)).toBe(false);
  });
});
