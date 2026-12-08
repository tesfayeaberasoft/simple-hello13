import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { StudentHistoryPage } from "@/features/historical-data/components/StudentHistoryPage";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/_authenticated/history/students")({
  head: () => historyHead(t.history.tabs.students),
  component: StudentHistoryPage,
});
