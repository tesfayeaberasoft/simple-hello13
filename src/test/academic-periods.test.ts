import { describe, expect, it } from "vitest";
import { tenantSeedData, migrateDbData } from "@/stores/db";
import { addAcademicPeriod, applyAcademicPeriodStatus, stripSeedAcademicYears } from "@/lib/rules/academic-periods";
import type { AcademicYear } from "@/types/models";

const y = (id: string, start: string, end: string, status: AcademicYear["status"]): AcademicYear => ({ id, name: id, startDate: start, endDate: end, status });

describe("school-scoped academic years", () => {
  it("a newly registered school starts with no academic years from Baja", () => {
    expect(tenantSeedData({ id: "school-new", slug: "new-school", schoolName: "አዲስ" }).academicYears).toEqual([]);
    expect(tenantSeedData({ id: "school-baja", slug: "baja", schoolName: "ባጃ" }).academicYears.length).toBeGreaterThan(0);
  });

  it("upgrade removes leaked sample years from other schools but keeps ones already in use", () => {
    const leaked = tenantSeedData({ id: "school-baja", slug: "baja", schoolName: "ባጃ" }).academicYears;
    const migrated = migrateDbData({ academicYears: leaked, classes: [] }, 17, "new-school");
    expect(migrated.academicYears).toEqual([]);
    const data = { academicYears: leaked, assessments: [{ academicYearId: "ay-2019" }] };
    stripSeedAcademicYears(data);
    expect(data.academicYears.map((r) => r.id)).toEqual(["ay-2019"]);
  });

  it("adding a year in Year closing makes the first one active and later ones planned", () => {
    const first = addAcademicPeriod([], { id: "a", name: "2019", startDate: "2026-09-11", endDate: "2027-09-10" });
    expect(first[0]?.status).toBe("active");
    const second = addAcademicPeriod(first, { id: "b", name: "2020", startDate: "2027-09-11", endDate: "2028-09-10" });
    expect(second[1]?.status).toBe("planned");
    expect(addAcademicPeriod(second, { id: "c", name: "dup", startDate: "2027-01-01", endDate: "2027-12-01" })).toHaveLength(2);
  });

  it("closing locks the year and reopening makes it usable again", () => {
    const years = [y("a", "2026-09-11", "2027-09-10", "active")];
    const closed = applyAcademicPeriodStatus(years, { startDate: "2026-09-11", endDate: "2027-09-10" }, "closed");
    expect(closed[0]?.status).toBe("closed");
    expect(applyAcademicPeriodStatus(closed, { startDate: "2026-09-11", endDate: "2027-09-10" }, "reopened")[0]?.status).toBe("active");
    const withOther = [...closed, y("b", "2027-09-11", "2028-09-10", "active")];
    expect(applyAcademicPeriodStatus(withOther, { startDate: "2026-09-11", endDate: "2027-09-10" }, "reopened")[0]?.status).toBe("planned");
  });
});
