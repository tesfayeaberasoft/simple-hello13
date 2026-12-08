import { useMyLeadership } from "@/components/leadership/use-my-leadership";
import { departmentKey } from "@/lib/rules/leadership-assignments";
import { useDb } from "@/stores/db";
import type { DepartmentKey } from "../types/historicalData";

/** Validated active appointments only; ended, foreign and inactive departments grant nothing. */
export function useHistoricalDepartments(): DepartmentKey[] {
  const { active } = useMyLeadership();
  const departments = useDb((state) => state.departments);
  return [...new Set(active.flatMap((assignment) => {
    const department = departments.find((item) => item.id === assignment.departmentId && item.tenant_id === assignment.tenant_id && item.active !== false);
    const key = departmentKey(department);
    return key ? [key] : [];
  }))].sort();
}
