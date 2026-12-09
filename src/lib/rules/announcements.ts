import type { Announcement, SchoolClass, Student, User } from "@/types/models";
import { EMPTY_LEADERSHIP_SCOPE, type LeadershipScope } from "./department-workspace";

export type RecipientCategory = "all" | "department" | "role" | "class" | "student";

/** Publisher recipient categories: individual users are no longer offered; students are picked directly. */
export function announcementRecipientCategories(canPublishAll: boolean): RecipientCategory[] {
  return [...(canPublishAll ? (["all"] as const) : []), "department", "role", "class", "student"];
}

/** Active students of the current school matching a name, code or username search. */
export function searchScopedStudents(students: readonly Student[], tenantId: string, schoolSlug: string, query: string): Student[] {
  const q = query.trim().toLowerCase();
  return students.filter(s => s.status === "active" && s.tenantId === tenantId && (!s.schoolSlug || s.schoolSlug === schoolSlug)
    && (!q || s.fullName.toLowerCase().includes(q) || (s.code ?? "").toLowerCase().includes(q) || (s.username ?? "").toLowerCase().includes(q)));
}

export function announcementTargetsUser(
  announcement: Announcement,
  user: User,
  students: Student[],
  classes: SchoolClass[],
  tenantId: string,
  schoolSlug: string,
  leadership: LeadershipScope = EMPTY_LEADERSHIP_SCOPE,
): boolean {
  if (announcement.tenant_id !== tenantId || announcement.schoolSlug !== schoolSlug) return false;
  if (user.tenantId !== tenantId || user.schoolSlug !== schoolSlug) return false;

  switch (announcement.targetType) {
    case "all":
      return false;
    case "role":
      return announcement.targetIds.includes(user.role) || leadership.roles.some((role) => announcement.targetIds.includes(role));
    case "department":
      return (!!user.departmentId && announcement.targetIds.includes(user.departmentId)) || leadership.departmentIds.some((id) => announcement.targetIds.includes(id));
    case "user":
      return (
        announcement.targetIds.includes(user.id) ||
        (!!user.studentId && announcement.targetIds.includes(user.studentId))
      );
    case "class": {
      const student = students.find(
        (row) => row.id === user.studentId && row.tenantId === tenantId && row.schoolSlug === schoolSlug,
      );
      const classIds = new Set([
        ...(student ? [student.classId] : []),
        ...(user.classIds ?? []),
        ...classes.filter((row) => row.teacherIds.includes(user.id)).map((row) => row.id),
      ]);
      return announcement.targetIds.some((id) => classIds.has(id));
    }
  }
}

export type AnnouncementWorkspace = "standard" | "student" | "leadership";

/** Keeps a student leader's student inbox separate from the selected department workspace. */
export function announcementInWorkspace(
  announcement: Announcement,
  user: User,
  students: Student[],
  classes: SchoolClass[],
  tenantId: string,
  schoolSlug: string,
  leadership: LeadershipScope,
  workspace: AnnouncementWorkspace,
  includeLeadershipInStudent = false,
): boolean {
  if (workspace === "standard") {
    return announcementVisibleToUser(announcement, user, students, classes, tenantId, schoolSlug, leadership);
  }
  if (workspace === "student") {
    if (announcement.authorId === user.id) return false;
    if (announcement.targetType === "department") {
      return includeLeadershipInStudent && announcementVisibleToUser(announcement, user, students, classes, tenantId, schoolSlug, leadership);
    }
    if (announcement.targetType === "role" && !announcement.targetIds.includes("student")) {
      if (!includeLeadershipInStudent || !leadership.roles.some((role) => announcement.targetIds.includes(role))) return false;
      return announcementVisibleToUser(announcement, user, students, classes, tenantId, schoolSlug, leadership);
    }
    return announcementVisibleToUser(announcement, user, students, classes, tenantId, schoolSlug, EMPTY_LEADERSHIP_SCOPE);
  }
  if (announcement.authorId !== user.id && !["all", "role", "department"].includes(announcement.targetType)) return false;
  if (announcement.authorId !== user.id && announcement.targetType === "role") {
    // Student-role targeting belongs to the student inbox; leadership sees only its own leadership roles.
    if (announcement.targetIds.includes("student")) return false;
    const leaderRoles = leadership.roles.filter((role) => role !== "student");
    if (!leaderRoles.some((role) => announcement.targetIds.includes(role))) return false;
    return announcementVisibleToUser(announcement, user, students, classes, tenantId, schoolSlug, leadership);
  }
  return announcementVisibleToUser(announcement, user, students, classes, tenantId, schoolSlug, leadership);
}

export function announcementVisibleToUser(
  announcement: Announcement,
  user: User,
  students: Student[],
  classes: SchoolClass[],
  tenantId: string,
  schoolSlug: string,
  leadership: LeadershipScope = EMPTY_LEADERSHIP_SCOPE,
): boolean {
  if (announcement.tenant_id !== tenantId || announcement.schoolSlug !== schoolSlug) return false;
  if (
    (user.tenantId && user.tenantId !== tenantId) ||
    (user.schoolSlug && user.schoolSlug !== schoolSlug)
  )
    return false;
  if (announcement.authorId === user.id) return true;

  switch (announcement.targetType) {
    case "all":
      return true;
    case "role":
      return announcement.targetIds.includes(user.role) || leadership.roles.some((role) => announcement.targetIds.includes(role));
    case "department":
      return (!!user.departmentId && announcement.targetIds.includes(user.departmentId)) || leadership.departmentIds.some((id) => announcement.targetIds.includes(id));
    case "user":
      return (
        announcement.targetIds.includes(user.id) ||
        (!!user.studentId && announcement.targetIds.includes(user.studentId))
      );
    case "class": {
      const student = students.find(
        (row) => row.id === user.studentId && (!row.tenantId || row.tenantId === tenantId),
      );
      const classIds = new Set([
        ...(student ? [student.classId] : []),
        ...(user.classIds ?? []),
        ...classes.filter((row) => row.teacherIds.includes(user.id)).map((row) => row.id),
      ]);
      return announcement.targetIds.some((id) => classIds.has(id));
    }
  }
}
