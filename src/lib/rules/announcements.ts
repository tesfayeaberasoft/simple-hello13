import type { Announcement, SchoolClass, Student, User } from "@/types/models";

export function announcementTargetsUser(
  announcement: Announcement,
  user: User,
  students: Student[],
  classes: SchoolClass[],
  tenantId: string,
  schoolSlug: string,
): boolean {
  if (announcement.tenant_id !== tenantId || announcement.schoolSlug !== schoolSlug) return false;
  if (user.tenantId !== tenantId || user.schoolSlug !== schoolSlug) return false;

  switch (announcement.targetType) {
    case "all":
      return false;
    case "role":
      return announcement.targetIds.includes(user.role);
    case "department":
      return !!user.departmentId && announcement.targetIds.includes(user.departmentId);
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

export function announcementVisibleToUser(
  announcement: Announcement,
  user: User,
  students: Student[],
  classes: SchoolClass[],
  tenantId: string,
  schoolSlug: string,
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
      return announcement.targetIds.includes(user.role);
    case "department":
      return !!user.departmentId && announcement.targetIds.includes(user.departmentId);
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
