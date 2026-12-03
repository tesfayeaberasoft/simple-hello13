import { createFileRoute } from "@tanstack/react-router";
import { DepartmentDashboardPage } from "@/components/leadership/DepartmentDashboardPage";
import { departmentDashboardHead, departmentDashboardSearch } from "@/components/leadership/department-route";

export const Route = createFileRoute("/_authenticated/department")({
  validateSearch: departmentDashboardSearch,
  head: departmentDashboardHead,
  component: DepartmentDashboardPage,
});
