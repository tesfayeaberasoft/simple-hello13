import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { DepartmentHistoryPage } from "@/features/historical-data/components/DepartmentHistoryPage";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/departments")({
  head: () => historyHead(t.history.tabs.departments),
  component: DepartmentHistoryPage,
});
