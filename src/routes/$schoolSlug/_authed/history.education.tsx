import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { EducationHistoryPage } from "@/features/historical-data/components/EducationHistoryPage";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/education")({
  head: () => historyHead(t.history.tabs.education),
  component: EducationHistoryPage,
});
