import { describe, expect, it } from "vitest";
import { NAV, navFor, primaryNavFor, homeNavPath } from "@/components/layout/nav-config";
import { can } from "@/lib/permissions";
import { homeRouteForRole } from "@/lib/rules/tenant-routing";

const keys = (r: Parameters<typeof navFor>[0]) => navFor(r).map((n) => n.key);

describe("role-isolated navigation", () => {
  it("chairperson keeps general menus but not standalone department workspaces", () => {
    const hidden = ["membership", "education", "arts", "communication", "secretary"];
    const expected = NAV.filter((n) => can("school_manager", n.perm) && !hidden.includes(n.key)).map((n) => n.key);
    expect(keys("school_manager")).toEqual(expected);
    expect(keys("school_manager")).toEqual(expect.arrayContaining(["dashboard", "students", "classes", "attendance", "finance", "assets", "reports", "mezmur", "events", "tasks", "announcements", "departments", "admin", "leadership"]));
    expect(can("school_manager", "leadership.view")).toBe(true);
    expect(can("school_manager", "leadership.manage")).toBe(true);
    for (const k of hidden) expect(keys("school_manager")).not.toContain(k);
  });
  it("teacher has class details and score entry without a standalone timetable", () => {
    expect(keys("teacher")).toEqual(expect.arrayContaining(["dashboard", "t-scores", "classes", "attendance"]));
    expect(navFor("teacher").some((item) => item.key === "t-schedule" || item.tab === "timetable")).toBe(false);
    expect(keys("teacher")).not.toContain("students");
    expect(keys("teacher")).not.toContain("divisions");
    expect(can("teacher", "students.view")).toBe(false);
  });
  it("membership head keeps its workspace plus the four shared pages", () => {
    expect(keys("membership_head")).toEqual(["m-home", "m-register", "m-attendance", "m-followup", "m-lifecycle", "events", "tasks", "mezmur", "announcements", "history"]);
    expect(keys("membership_head")).not.toContain("leadership");
    expect(can("membership_head", "leadership.view")).toBe(false);
    expect(can("membership_head", "leadership.manage")).toBe(false);
    expect(navFor("membership_head").filter((n) => n.key.startsWith("m-")).every((n) => n.to === "/membership" || n.to === "/attendance")).toBe(true);
    expect(primaryNavFor("membership_head").every((n) => n.key.startsWith("m-"))).toBe(true);
    expect(homeRouteForRole("membership_head")).toBe("/$schoolSlug/membership");
    expect(homeNavPath("membership_head")).toBe("/membership");
  });
  it("education head keeps its workspace plus shared pages, never the teacher's", () => {
    expect(keys("education_head")).toEqual(["e-home", "e-teachers", "e-timetable", "e-attendance", "e-scores", "events", "tasks", "mezmur", "announcements", "history"]);
    expect(keys("education_head")).not.toContain("dashboard");
    expect(primaryNavFor("education_head").every((n) => n.key.startsWith("e-"))).toBe(true);
    expect(homeRouteForRole("education_head")).toBe("/$schoolSlug/education");
  });
});
