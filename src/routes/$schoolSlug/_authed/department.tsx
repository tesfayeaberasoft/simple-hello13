import { createFileRoute } from "@tanstack/react-router";
import { DepartmentDashboardPage } from "@/components/leadership/DepartmentDashboardPage";
import { departmentDashboardHead, departmentDashboardSearch } from "@/components/leadership/department-route";

export const Route = createFileRoute("/$schoolSlug/_authed/department")({
  validateSearch: departmentDashboardSearch,
  head: departmentDashboardHead,
  component: DepartmentDashboardPage,
});
