import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildReport, type ReportData } from "@/lib/rules/reports";

const scope = { tenantId: "t1", slug: "s1" };
const user = { id: "u", role: "manager", active: true, tenantId: "t1", schoolSlug: "s1" } as never;
const base = (): ReportData => ({
  tenantId: "t1", tenantSlug: "s1", settings: { schoolName: "S" },
  academicYears: [
    { id: "y19", name: "2019", startDate: "2026-09-11", endDate: "2027-07-07", status: "closed" },
    { id: "y20", name: "2020", startDate: "2027-09-12", endDate: "2028-07-07", status: "active" },
  ],
  classes: [{ id: "c1", name: "A", sublevels: [] }, { id: "c2", name: "B", sublevels: [] }],
  students: [
    { id: "a", code: "A1", fullName: "Abebe", classId: "c2", status: "active", joinDate: "2026-09-20", tenantId: "t1",
      enrollments: [{ academicYearId: "y19", classId: "c1" }, { academicYearId: "y20", classId: "c2" }] },
    { id: "b", code: "B1", fullName: "Bekele", classId: "c1", status: "active", joinDate: "2026-09-20", tenantId: "t1",
      enrollments: [{ academicYearId: "y19", classId: "c1" }] },
  ],
} as unknown as ReportData);
const run = (year: number) => buildReport(base(), user, scope, { department: "membership", kind: "students", period: "annual", year, segment: 1, classId: "", levelId: "", status: "", calendar: "ethiopian" }, "2027-10-01T00:00:00Z");

describe("student report by academic year", () => {
  it("shows only 2020-enrolled students in 2020, with their 2020 class", () => {
    const rows = run(2020)!.rows;
    expect(rows.map(r => r[1])).toEqual(["Abebe"]);
    expect(rows[0]![2]).toBe("B");
  });
  it("2019 lists 2019 enrollments without 2020 classes", () => {
    const rows = run(2019)!.rows;
    expect(rows.map(r => r[1]).sort()).toEqual(["Abebe", "Bekele"]);
    expect(rows.every(r => r[2] === "A")).toBe(true);
  });
});

describe("UI placement", () => {
  it("admin settings no longer embeds year closing", () => {
    expect(readFileSync("src/components/admin/AdminPage.tsx", "utf8")).not.toMatch(/YearClosing|tabs\.closing/);
  });
  it("active bottom-nav item is solid orange with white icon and text", () => {
    const src = readFileSync("src/components/layout/AppShell.tsx", "utf8");
    expect(src).toContain('active ? "bg-primary font-semibold text-primary-foreground');
  });
});
