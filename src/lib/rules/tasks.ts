import type { Task, User } from "@/types/models";
import { EMPTY_LEADERSHIP_SCOPE, type LeadershipScope } from "./department-workspace";

/** Direct assignments plus department tasks represented by the user's current active leadership. */
export function taskVisibleToUser(
  task: Task,
  user: User,
  leadership: LeadershipScope = EMPTY_LEADERSHIP_SCOPE,
): boolean {
  if (task.assigneeUserId) return task.assigneeUserId === user.id;
  if (!task.departmentId) return false;
  if (user.role !== "student" && user.departmentId === task.departmentId) return true;
  return leadership.departmentIds.includes(task.departmentId);
}
