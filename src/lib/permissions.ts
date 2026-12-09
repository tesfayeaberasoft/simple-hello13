import type { Role } from "@/types/models";
import { canViewHistory } from "@/features/historical-data/rules/historicalRules";

export type Permission =
  | "dashboard.view"
  | "students.view"
  | "students.register"
  | "students.edit"
  | "students.import"
  | "students.promote"
  | "classes.view"
  | "classes.manage"
  | "attendance.view"
  | "attendance.record"
  | "finance.view"
  | "finance.record"
  | "finance.verify"
  | "finance.correct"
  | "finance.review_high"
  | "assets.view"
  | "assets.manage"
  | "divisions.view"
  | "divisions.manage"
  | "communication.view"
  | "communication.manage"
  | "secretary.view"
  | "secretary.manage"
  | "arts.view"
  | "arts.manage"
  | "departments.view"
  | "departments.manage"
  | "development.view"
  | "development.manage"
  | "mezmur.library"
  | "mezmur.view"
  | "mezmur.manage"
  | "events.view"
  | "events.manage"
  | "tasks.view"
  | "tasks.manage"
  | "announcements.view"
  | "announcements.create_all"
  | "announcements.create_department"
  | "reports.view"
  | "history.view"
  | "export_reports"
  | "membership.view"
  | "membership.manage"
  | "leadership.view"
  | "leadership.manage"
  | "education.view"
  | "education.manage"
  | "admin.users"
  | "admin.settings"
  | "admin.audit"
  | "admin.years";

const ALL_VIEW: Permission[] = ["dashboard.view", "mezmur.library", "announcements.view", "events.view", "tasks.view"];

const LEGACY_PERMISSIONS: Record<import("./rules/roles").LegacyRole, Permission[]> = {
  manager: [
    ...ALL_VIEW,
    "students.view",
    "students.register",
    "students.edit",
    "students.import",
    "students.promote",
    "classes.view",
    "classes.manage",
    "attendance.view",
    "finance.view",
    "finance.review_high",
    "assets.view",
    "departments.view",
    "departments.manage",
    "arts.view",
    "mezmur.manage",
    "arts.manage",
    "communication.view",
    "communication.manage",
    "secretary.view",
    "secretary.manage",
    "development.view",
    "mezmur.view",
    "events.manage",
    "tasks.manage",
    "announcements.create_all",
    "reports.view",
    "membership.view",
    "membership.manage",
    "leadership.view",
    "leadership.manage",
    "education.view",
    "education.manage",
    // System administration (merged from the former System Administrator role)
    "admin.users",
    "admin.settings",
    "admin.audit",
    "admin.years",
  ],
  finance: [
    ...ALL_VIEW,
    "finance.view",
    "finance.record",
    "finance.verify",
    "finance.correct",
    "reports.view",
  ],
  asset: [...ALL_VIEW, "assets.view", "assets.manage", "reports.view"],
  teacher: [...ALL_VIEW, "classes.view", "attendance.view", "attendance.record", "education.view"],
  development: [
    ...ALL_VIEW,
    "departments.view",
    "development.view",
    "development.manage",
    "announcements.create_department",
    "reports.view",
  ],
  mezmur: [
    ...ALL_VIEW,
    "departments.view",
    "mezmur.view",
    "mezmur.manage",
    "announcements.create_department",
  ],
  student: [...ALL_VIEW, "attendance.view"],
};

/** UI permissions for the on-device prototype; platform authority is not a tenant role. */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ...LEGACY_PERMISSIONS,
  system_admin: [],
  school_manager: LEGACY_PERMISSIONS.manager,
  membership_head: [...ALL_VIEW, "students.view", "students.register", "students.edit", "students.import", "students.promote", "departments.view", "announcements.create_department", "membership.view", "membership.manage", "attendance.view", "attendance.record"],
  education_head: [...ALL_VIEW, "students.view", "students.edit", "students.promote", "classes.view", "attendance.view", "attendance.record", "departments.view", "reports.view", "announcements.create_department", "education.view", "education.manage", "tasks.manage"],
  communication_head: ["communication.view", "communication.manage", ...ALL_VIEW, "departments.view", "events.manage", "announcements.create_all", "announcements.create_department"],
  secretary: ["secretary.view", "secretary.manage", ...ALL_VIEW, "departments.view", "reports.view", "tasks.manage", "announcements.create_all"],
  finance_head: LEGACY_PERMISSIONS.finance,
  asset_head: LEGACY_PERMISSIONS.asset,
  mezmur_head: LEGACY_PERMISSIONS.mezmur,
  arts_head: [...ALL_VIEW, "departments.view", "arts.view", "arts.manage", "announcements.create_department"],
  development_head: LEGACY_PERMISSIONS.development,
  department_member: [...ALL_VIEW, "departments.view"],
};

export function can(role: Role | undefined, perm: Permission): boolean {
  if (!role) return false;
  if (perm === 'history.view') return canViewHistory(role);
  if (perm === 'reports.view' || perm === 'export_reports') return ['school_manager','manager','membership_head','education_head','finance_head','finance','asset_head','asset','mezmur_head','mezmur','arts_head','communication_head','secretary','development_head','development'].includes(role);
  return ROLE_PERMISSIONS[role]?.includes(perm) ?? false;
}
