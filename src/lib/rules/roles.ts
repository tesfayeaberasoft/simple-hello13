import type { OrganizationalRole, Role } from "@/types/models";
export const ORGANIZATIONAL_ROLES: OrganizationalRole[] = ["system_admin", "school_manager", "membership_head", "education_head", "communication_head", "secretary", "finance_head", "asset_head", "mezmur_head", "arts_head", "development_head", "teacher", "student"];
export const isSchoolManager = (role: string) => role === "manager" || role === "school_manager";
export type LegacyRole = "manager" | "finance" | "asset" | "teacher" | "development" | "mezmur" | "student";
/** Presentation only: authority always comes from can(), never this mapping. */
export function legacyPresentationRole(role: Role): LegacyRole | "organization" {
  switch (role) {
    case "school_manager": return "manager";
    case "finance_head": return "finance";
    case "asset_head": return "asset";
    case "mezmur_head": return "mezmur";
    case "development_head": return "development";
    case "manager": case "finance": case "asset": case "teacher": case "development": case "mezmur": case "student": return role;
    default: return "organization";
  }
}
/** Closest legacy dashboard/nav layout for any role; presentation only, permissions still come from can(). */
export function presentationKey(role: Role): LegacyRole {
  const r = legacyPresentationRole(role);
  if (r !== "organization") return r;
  switch (role) {
    case "education_head": return "teacher";
    case "arts_head": return "mezmur";
    case "communication_head": case "department_member": return "development";
    default: return "manager";
  }
}
