import {
  ArrowLeft,
  ArrowRightLeft,
  BarChart3,
  Building2,
  History,
  Contact,
  NotebookPen,
  UsersRound,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  ListTodo,
  Megaphone,
  Music,
  Package,
  School,
  Settings,
  Sprout,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { t } from "@/i18n";
import type { Accent } from "@/lib/accent";
import { can, type Permission } from "@/lib/permissions";
import type { Department, Role, RoleHolder, Teacher, User } from "@/types/models";
import { hasTeachingResponsibility } from '@/lib/rules/teacher-registration';
import { assignmentPermissions, departmentKey, isAssignmentActive } from "@/lib/rules/leadership-assignments";
import { DEPARTMENT_ROLES } from "@/lib/rules/department-workspace";
import { todayIso } from "@/lib/ethiopian-calendar";
import { presentationKey, type LegacyRole } from "@/lib/rules/roles";

export type NavPath =
  | "/dashboard"
  | "/students"
  | "/classes"
  | "/attendance"
  | "/membership"
  | "/leadership"
  | "/education"
  | "/finance"
  | "/assets"
  | "/departments"
  | "/development"
  | "/arts"
  | "/communication"
  | "/secretary"
  | "/mezmur"
  | "/mezmur-library"
  | "/events"
  | "/tasks"
  | "/announcements"
  | "/reports"
  | "/history"
  | "/history/students"
  | "/history/education"
  | "/history/leadership"
  | "/history/departments"
  | "/history/finance"
  | "/history/attendance"
  | "/history/assets"
  | "/history/documents"
  | "/history/timeline"
  | "/history/report"
  | "/admin"
  | "/department";

export interface NavItem {
  key: string;
  to: NavPath;
  label: string;
  short: string;
  icon: LucideIcon;
  perm: Permission;
  accent: Accent;
  group: keyof typeof t.nav.groups;
  /** Optional department section, carried as `?tab=` on the department page. */
  tab?: string;
  /** Department a leadership item manages, carried as `?d=`. */
  dept?: string;
  mode?: 'teacher' | 'student';
}

export const NAV: NavItem[] = [
  { key: "dashboard", to: "/dashboard", label: t.nav.dashboard, short: t.nav.dashboard, icon: LayoutDashboard, perm: "dashboard.view", accent: "brand", group: "main" },
  { key: "students", to: "/students", label: t.nav.students, short: t.nav.students, icon: GraduationCap, perm: "students.view", accent: "sky", group: "academic" },
  { key: "classes", to: "/classes", label: t.nav.classes, short: t.nav.classes, icon: School, perm: "classes.view", accent: "teal", group: "academic" },
  { key: "attendance", to: "/attendance", label: t.nav.attendance, short: t.nav.attendanceShort, icon: ClipboardCheck, perm: "attendance.view", accent: "success", group: "academic" },
  { key: "membership", to: "/membership", label: t.phase2.membership.title, short: t.phase2.membership.short, icon: Contact, perm: "membership.view", accent: "sky", group: "academic" },
  { key: "leadership", to: "/leadership", label: t.membershipLeadership.tabs.leaders, short: t.membershipLeadership.tabs.leaders, icon: UsersRound, perm: "leadership.view", accent: "teal", group: "community" },
  { key: "education", to: "/education", label: t.phase2.education.title, short: t.phase2.education.short, icon: NotebookPen, perm: "education.view", accent: "teal", group: "academic" },
  { key: "finance", to: "/finance", label: t.nav.finance, short: t.nav.finance, icon: Wallet, perm: "finance.view", accent: "gold", group: "operations" },
  { key: "assets", to: "/assets", label: t.nav.assets, short: t.nav.assets, icon: Package, perm: "assets.view", accent: "orange", group: "operations" },
  { key: "events", to: "/events", label: t.nav.events, short: t.nav.eventsShort, icon: CalendarDays, perm: "events.view", accent: "rose", group: "operations" },
  { key: "tasks", to: "/tasks", label: t.nav.tasks, short: t.nav.tasks, icon: ListTodo, perm: "tasks.view", accent: "lime", group: "operations" },
  { key: "departments", to: "/departments", label: t.nav.departments, short: t.nav.departmentsShort, icon: Building2, perm: "departments.view", accent: "navy", group: "community" },
  { key: "development", to: "/development", label: t.nav.development, short: t.nav.development, icon: Sprout, perm: "development.view", accent: "success", group: "community" },
  { key: "mezmur", to: "/mezmur-library", label: t.nav.mezmur, short: t.nav.mezmurShort, icon: Music, perm: "mezmur.library", accent: "rose", group: "community" },
  { key: "arts", to: "/arts", label:t.phase3.arts, short:t.phase3.arts, icon:NotebookPen, perm:"arts.view", accent:"orange",group:"community" },
  { key: "communication", to: "/communication", label:t.phase3.communication, short:t.phase3.communication, icon:Megaphone, perm:"communication.view", accent:"brand",group:"community" },
  { key: "secretary", to: "/secretary", label:t.phase3.secretary, short:t.phase3.secretary, icon:NotebookPen, perm:"secretary.view", accent:"teal",group:"community" },
  { key: "announcements", to: "/announcements", label: t.nav.announcements, short: t.nav.announcementsShort, icon: Megaphone, perm: "announcements.view", accent: "orange", group: "community" },
  { key: "reports", to: "/reports", label: t.nav.reports, short: t.nav.reports, icon: BarChart3, perm: "reports.view", accent: "teal", group: "system" },
  { key: "history", to: "/history", label: t.history.title, short: t.history.short, icon: History, perm: "history.view", accent: "gold", group: "system" },
  { key: "admin", to: "/admin", label: t.nav.settings, short: t.nav.settingsShort, icon: Settings, perm: "admin.users", accent: "navy", group: "system" },
];

/** Student-dashboard menus that never appear inside the teaching workspace. */
export const STUDENT_ONLY_IN_TEACHING: readonly string[] = ["events", "mezmur", "announcements"];
export const EXTERNAL_TEACHER_HIDDEN_NAV: readonly string[] = ["events", "mezmur"];

/** The exit link back to the student dashboard is never shown as the current page. */
export const navLinkCanBeActive = (key?: string) => key !== 'ld-back';

export const SHARED_NAV_KEYS = ["mezmur", "announcements", "events", "tasks"] as const;

function sharedNavFor(role: Role, externalTeacher = false): NavItem[] {
  return NAV.filter((item) => ((SHARED_NAV_KEYS as readonly string[]).includes(item.key) || item.key === 'history') && can(role, item.perm) && !(externalTeacher && role === 'teacher' && EXTERNAL_TEACHER_HIDDEN_NAV.includes(item.key)));
}

const dm = t.phase2.deptNav.membership;
const de = t.phase2.deptNav.education;

/** Standalone Membership Department workspace (membership_head only). */
export const MEMBERSHIP_NAV: NavItem[] = [
  { key: "m-home", to: "/membership", label: t.nav.dashboard, short: t.nav.dashboard, icon: LayoutDashboard, perm: "membership.view", accent: "brand", group: "main" },
  { key: "m-register", to: "/membership", tab: "members", label: dm.register, short: dm.registerShort, icon: UsersRound, perm: "membership.view", accent: "sky", group: "academic" },
  { key: "m-attendance", to: "/attendance", label: dm.attendance, short: dm.attendanceShort, icon: ClipboardCheck, perm: "attendance.view", accent: "success", group: "academic" },
  { key: "m-followup", to: "/membership", tab: "followUp", label: dm.followUp, short: dm.followUpShort, icon: Contact, perm: "membership.view", accent: "rose", group: "academic" },
  { key: "m-lifecycle", to: "/membership", tab: "lifecycle", label: t.membershipLeadership.membershipHistory, short: t.membershipLeadership.tabs.history, icon: ArrowRightLeft, perm: "membership.view", accent: "sky", group: "academic" },
];

/** Standalone Education & Training Department workspace (education_head only). */
export const EDUCATION_NAV: NavItem[] = [
  { key: "e-home", to: "/education", label: t.nav.dashboard, short: t.nav.dashboard, icon: LayoutDashboard, perm: "education.view", accent: "brand", group: "main" },
  { key: "e-teachers", to: "/education", tab: "teachers", label: de.teachers, short: de.teachersShort, icon: UsersRound, perm: "education.view", accent: "sky", group: "academic" },
  { key: "e-timetable", to: "/education", tab: "timetable", label: de.timetable, short: de.timetableShort, icon: CalendarDays, perm: "education.view", accent: "teal", group: "academic" },
  { key: "e-attendance", to: "/education", tab: "attendance", label: de.attendance, short: de.attendanceShort, icon: ClipboardCheck, perm: "education.view", accent: "success", group: "academic" },
  { key: "e-scores", to: "/education", tab: "scores", label: de.scores, short: de.scoresShort, icon: NotebookPen, perm: "education.view", accent: "gold", group: "academic" },
  { key: "tasks", to: "/tasks", label: t.nav.tasks, short: t.nav.tasks, icon: ListTodo, perm: "tasks.view", accent: "lime", group: "operations" },
];

/** Department pages that live in a head's own workspace, never in these roles' menus. */
const HIDDEN_FOR: Partial<Record<Role, string[]>> = {
  school_manager: ["membership", "education", "arts", "communication", "secretary"],
  manager: ["membership", "education", "arts", "communication", "secretary"],
};

export const TEACHER_NAV: NavItem[] = [
  { key: "dashboard", to: "/dashboard", label: t.nav.dashboard, short: t.nav.dashboard, icon: LayoutDashboard, perm: "dashboard.view", accent: "brand", group: "main" },
  { key: "t-scores", to: "/education", tab: "scores", label: t.phase2.education.teacherScores, short: de.scoresShort, icon: NotebookPen, perm: "education.view", accent: "gold", group: "academic" },
  { key: "classes", to: "/classes", label: t.nav.classes, short: t.nav.classes, icon: School, perm: "classes.view", accent: "teal", group: "academic" },
  { key: "attendance", to: "/attendance", label: t.nav.attendance, short: t.nav.attendanceShort, icon: ClipboardCheck, perm: "attendance.view", accent: "success", group: "academic" },
];

/** Account-aware menus preserve student identity and restrict newly registered external teachers. */
export function teachingNavFor(user: User | undefined, teachers: readonly Teacher[], tenantId: string | null, slug: string | null, base: NavItem[], inTeaching = false): NavItem[] {
  const teacherItem: NavItem = { key: 't-workspace', to: '/education', label: t.phase2.education.teacherWorkspace, short: t.phase2.education.teachers, icon: NotebookPen, perm: 'education.view', accent: 'teal', group: 'academic' };
  if (user?.teacherOnly && user.role === 'teacher') return base.filter((item) => !EXTERNAL_TEACHER_HIDDEN_NAV.includes(item.key));
  if (user?.role !== 'student' || !hasTeachingResponsibility(user, teachers, tenantId, slug)) return base;
  if (inTeaching) return [backToStudentNav(), ...navFor('teacher').filter((item) => !STUDENT_ONLY_IN_TEACHING.includes(item.key)).map((item): NavItem => ({ ...item, mode: 'teacher' }))];
  return [...base, teacherItem];
}

export const DEVELOPMENT_NAV: NavItem[] = [
  { key: "dashboard", to: "/dashboard", label: t.nav.dashboard, short: t.nav.dashboard, icon: LayoutDashboard, perm: "dashboard.view", accent: "brand", group: "main" },
  { key: "development", to: "/development", label: t.nav.development, short: t.nav.development, icon: Sprout, perm: "development.view", accent: "success", group: "community" },
  { key: "reports", to: "/reports", label: t.nav.reports, short: t.nav.reports, icon: BarChart3, perm: "reports.view", accent: "teal", group: "system" },
];

/** Four thumb-reach shortcuts per role for the mobile bottom bar. */
const PRIMARY: Record<LegacyRole, string[]> = {
  manager: ["dashboard", "students", "attendance", "finance"],
  finance: ["dashboard", "finance", "reports", "announcements"],
  asset: ["dashboard", "assets", "events", "reports"],
  teacher: ["dashboard", "t-scores", "attendance", "announcements"],
  development: ["dashboard", "development", "reports", "announcements"],
  mezmur: ["dashboard", "mezmur", "events", "announcements"],
  student: ["dashboard", "attendance", "mezmur", "announcements"],
};

const PHASE3_NAV: Partial<Record<Role,NavItem[]>> = {};
const deptSections: Array<[Role, NavPath, Permission, Array<[string,string]>]> = [
  ['mezmur_head','/mezmur','mezmur.view',[['',t.phase3.home],['songs',t.phase3.songs],['practices',t.phase3.practices],['media',t.phase3.media]]],
  ['arts_head','/arts','arts.view',[['',t.phase3.home],['programs',t.phase3.programs],['rehearsals',t.phase3.rehearsals],['completed',t.phase3.completed]]],
  ['communication_head','/communication','communication.view',[['',t.phase3.home],['announcements',t.phase3.announcements],['scheduled',t.phase3.scheduled],['history',t.phase3.history]]],
  ['secretary','/secretary','secretary.view',[['',t.phase3.home],['meetings',t.phase3.meetings],['minutes',t.phase3.minutes],['documents',t.phase3.documents],['members',t.phase3.members]]],
];
for (const [role,to,perm,sections] of deptSections) PHASE3_NAV[role]=sections.map(([tab,label],i)=>({key:`${role}-${i}`,to,perm,label:i===0?t.nav.dashboard:label,short:i===0?t.nav.dashboard:label,icon:i===0?LayoutDashboard:i===2?CalendarDays:NotebookPen,accent:'brand',group:i===0?'main':'community',...(tab?{tab}:{})}));
PHASE3_NAV.mezmur=PHASE3_NAV.mezmur_head??[];
export function navFor(role: Role | undefined, externalTeacher = false): NavItem[] {
  if (role && PHASE3_NAV[role]) {
    return [...(PHASE3_NAV[role] ?? []).filter((item) => can(role, item.perm)), ...sharedNavFor(role)];
  }
  if (role === "membership_head") {
    return [...MEMBERSHIP_NAV.filter((item) => can(role, item.perm)), ...sharedNavFor(role)];
  }
  if (role === "education_head") {
    return [...EDUCATION_NAV.filter((item) => can(role, item.perm)), ...sharedNavFor(role).filter(item => item.key !== 'tasks')];
  }
  if (role === "teacher") {
    return [...TEACHER_NAV.filter((item) => can(role, item.perm)), ...sharedNavFor(role, externalTeacher)];
  }
  if (role === "development_head" || role === "development") {
    return [...DEVELOPMENT_NAV.filter((item) => can(role, item.perm)), ...sharedNavFor(role)];
  }
  const hidden = (role && HIDDEN_FOR[role]) || [];
  return NAV.filter((n) => can(role, n.perm) && !hidden.includes(n.key));
}

export function primaryNavFor(role: Role | undefined, externalTeacher = false): NavItem[] {
  if (!role) return [];
  if(PHASE3_NAV[role]) return navFor(role).slice(0,4);
  if (role === "membership_head" || role === "education_head" || role === "teacher") return navFor(role, externalTeacher).slice(0, 4);
  return PRIMARY[presentationKey(role)].map((k) => NAV.find((n) => n.key === k)).filter((n): n is NavItem => !!n && can(role, n.perm));
}

/** Home link for the header logo: department heads return to their own workspace. */
export function homeNavPath(role: Role | undefined): NavPath {
  if (role && PHASE3_NAV[role]) return PHASE3_NAV[role]?.[0]?.to??"/dashboard";
  if (role === "membership_head") return "/membership";
  if (role === "education_head") return "/education";
  return "/dashboard";
}

/** "Department management" items for a student's selected active assignment; none without one. */
export function leadershipNavFor(assignment: RoleHolder | undefined, departments: readonly Department[], today = todayIso()): NavItem[] {
  const dept = assignment?.departmentId;
  if (!assignment || !dept || !isAssignmentActive(assignment, today)) return [];
  const department = departments.find(d => d.id === dept && d.tenant_id === assignment.tenant_id && d.active !== false);
  const key = departmentKey(department);
  if (!key) return [];
  const role = DEPARTMENT_ROLES[key];
  const historyItem: NavItem = {
    key: 'ld-historical', to: '/history', label: t.history.title, short: t.history.short,
    icon: History, perm: 'history.view', accent: 'gold', group: 'department',
  };
  if (key === 'finance' || key === 'assets') {
    const destinations: Array<{ key: string; tab: string; label: string; icon: LucideIcon; perm: Permission }> = key === 'finance' ? [
      { key: 'ld-finance-dashboard', tab: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard, perm: 'dashboard.view' },
      { key: 'ld-finance', tab: 'finance-overview', label: t.nav.finance, icon: Wallet, perm: 'finance.view' },
      { key: 'ld-finance-tasks', tab: 'department-tasks', label: t.nav.tasks, icon: ListTodo, perm: 'tasks.view' },
      { key: 'ld-report', tab: 'department-report', label: t.nav.reports, icon: BarChart3, perm: 'reports.view' },
    ] : [
      { key: 'ld-assets-dashboard', tab: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard, perm: 'dashboard.view' },
      { key: 'ld-assets', tab: 'assets-overview', label: t.nav.assets, icon: Package, perm: 'assets.view' },
      { key: 'ld-assets-tasks', tab: 'department-tasks', label: t.nav.tasks, icon: ListTodo, perm: 'tasks.view' },
      { key: 'ld-report', tab: 'department-report', label: t.nav.reports, icon: BarChart3, perm: 'reports.view' },
    ];
    return [...destinations.filter(item => can(role, item.perm)).map((item): NavItem => ({
      ...item, to: '/department', dept, short: item.label, group: 'department', accent: 'brand',
    })), historyItem];
  }
  const own = navFor(role).filter(item => (!(SHARED_NAV_KEYS as readonly string[]).includes(item.key) || key === 'education' && item.key === 'tasks') && item.key !== 'reports' && item.key !== 'history');
  const operational: NavItem[] = own;
  const mapped = operational.map((item, index): NavItem => ({
    ...item, key: `ld-${item.key}`, to: '/department', group: 'department', dept,
    label: index === 0 ? t.studentLeadership.nav.overview : item.label,
    short: index === 0 ? t.studentLeadership.nav.overview : item.label,
    ...(item.to === '/attendance' ? { tab: 'membership-attendance' } : {}),
    ...(item.to === '/tasks' ? { tab: 'department-tasks' } : {}),
    ...(key === 'development' && item.key === 'development' ? { tab: 'projects' } : {}),
  }));
  const announcementItem: NavItem[] = assignmentPermissions(assignment, departments).includes('communication.announcements.manage') ? [{
    key: 'ld-announcements', to: '/announcements', dept, label: t.nav.announcements, short: t.nav.announcementsShort,
    icon: Megaphone, perm: 'announcements.create_department', accent: 'orange', group: 'department',
  }] : [];
  return [...mapped, ...announcementItem, { key: 'ld-report', to: '/department', tab: 'department-report', dept,
    label: t.nav.reports, short: t.nav.reports, icon: BarChart3, perm: 'reports.view', accent: 'teal', group: 'department' }, historyItem];
}

function backToStudentNav(): NavItem {
  return { key: 'ld-back', to: '/dashboard', label: t.studentLeadership.backToStudent,
    short: t.nav.dashboard, icon: ArrowLeft, perm: 'dashboard.view', accent: 'brand', group: 'main' };
}

/** Student leaders see management links only after explicitly entering their department workspace. */
export function workspaceNavFor(role: Role | undefined, inDepartment: boolean, assignment: RoleHolder | undefined, departments: readonly Department[], today = todayIso(), externalTeacher = false): NavItem[] {
  if (role !== 'student' || !inDepartment) return navFor(role, externalTeacher);
  return [...leadershipNavFor(assignment, departments, today), backToStudentNav()];
}

/** The phone shortcuts follow the same explicit student/department workspace switch. */
export function workspacePrimaryNavFor(role: Role | undefined, inDepartment: boolean, assignment: RoleHolder | undefined, departments: readonly Department[], today = todayIso(), externalTeacher = false): NavItem[] {
  if (role !== 'student' || !inDepartment) return primaryNavFor(role, externalTeacher);
  return [...leadershipNavFor(assignment, departments, today).slice(0, 3), backToStudentNav()];
}
