import { describe, expect, it } from "vitest";
import { defaultOrganization, organizationError } from "@/lib/rules/organization";
import { ORGANIZATIONAL_ROLES, presentationKey } from "@/lib/rules/roles";
import { ROLE_PERMISSIONS } from "@/lib/permissions";

describe("phase 1 organization", () => {
  it("seeds 9 departments with Mezmur and Arts separate", () => {
    const { departments } = defaultOrganization("t1");
    expect(departments).toHaveLength(9);
    expect(departments.find(d => d.standardKey === "mezmur")?.id).not.toBe(departments.find(d => d.standardKey === "arts")?.id);
  });
  it("blocks adding a level under an archived division", () => {
    const org = defaultOrganization("t1");
    const div = org.divisions[0]!;
    const divisions = [{ ...div, archived: true }, ...org.divisions.slice(1)];
    const err = organizationError({ departments: org.departments, divisions, levels: org.levels, users: [] },
      { entity: "level", record: { id: "new", tenant_id: "t1", division_id: div.id, name: "አዲስ", order: 9, active: true, archived: false } }, "t1");
    expect(err).not.toBeNull();
  });
  it("rejects records from another tenant", () => {
    const org = defaultOrganization("t1");
    const err = organizationError({ ...org, users: [] }, { entity: "division", record: { ...org.divisions[0]!, tenant_id: "t2" } }, "t1");
    expect(err).not.toBeNull();
  });
  it("gives all 13 roles permissions and a layout", () => {
    expect(ORGANIZATIONAL_ROLES).toHaveLength(13);
    for (const r of ORGANIZATIONAL_ROLES) { expect(ROLE_PERMISSIONS[r]).toBeDefined(); expect(presentationKey(r)).toBeTruthy(); }
  });
});
