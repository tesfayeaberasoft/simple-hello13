import { describe, expect, it } from "vitest";
import { navFor, SHARED_NAV_KEYS } from "@/components/layout/nav-config";
import { workspaceAllows } from "@/lib/rules/phase3";
import { t } from "@/i18n";
import type { Role } from "@/types/models";

const SCHOOL_ROLES: Role[] = [
  "school_manager",
  "membership_head",
  "education_head",
  "communication_head",
  "secretary",
  "finance_head",
  "asset_head",
  "mezmur_head",
  "arts_head",
  "department_member",
  "teacher",
  "student",
];

const SHARED_PATHS = {
  mezmur: "/mezmur-library",
  announcements: "/announcements",
  events: "/events",
  tasks: "/tasks",
} as const;

const SHARED_LABELS = {
  mezmur: "መዝሙር",
  announcements: "ማስታወቂያዎች",
  events: "ዝግጅትና በዓላት",
  tasks: "ተግባራት",
} as const;

describe("shared school navigation", () => {
  it.each(SCHOOL_ROLES)("%s has all four shared menus and can open their pages", (role) => {
    const items = navFor(role);

    for (const key of SHARED_NAV_KEYS) {
      const item = items.find((candidate) => candidate.key === key);
      expect(item, `${role}: ${key}`).toBeDefined();
      expect(item?.label).toBe(SHARED_LABELS[key]);
      expect(item?.to).toBe(SHARED_PATHS[key]);
      expect(workspaceAllows(role, `/baja${SHARED_PATHS[key]}`)).toBe(true);
    }
  });

  it("uses the member label and library destination for every shared Mezmur menu", () => {
    for (const role of SCHOOL_ROLES) {
      const mezmur = navFor(role).find((item) => item.key === "mezmur");
      expect(mezmur?.label).toBe(t.nav.mezmur);
      expect(mezmur?.label).not.toBe(t.phase3.mezmur);
      expect(mezmur?.to).toBe("/mezmur-library");
    }
  });
});

describe("Teacher student-list isolation", () => {
  it("blocks both the list and direct student-detail paths", () => {
    expect(workspaceAllows("teacher", "/baja/students")).toBe(false);
    expect(workspaceAllows("teacher", "/baja/students/s-1")).toBe(false);
    expect(workspaceAllows("teacher", "/baja/education")).toBe(true);
  });
});

describe("Chairperson department-menu cleanup", () => {
  it("omits all four standalone department management menus", () => {
    const labels = navFor("school_manager").map((item) => item.label);

    for (const label of [t.phase3.mezmur, t.phase3.arts, t.phase3.communication, t.phase3.secretary]) {
      expect(labels).not.toContain(label);
    }
  });

  it("keeps Mezmur pointed to the shared library, not the head dashboard", () => {
    const mezmur = navFor("school_manager").find((item) => item.key === "mezmur");

    expect(mezmur).toMatchObject({ label: t.nav.mezmur, to: "/mezmur-library" });
    expect(workspaceAllows("school_manager", "/baja/mezmur-library")).toBe(true);
    expect(workspaceAllows("school_manager", "/baja/mezmur")).toBe(false);
  });
});
