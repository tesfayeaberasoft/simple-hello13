import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { LeadershipHistoryPage } from "@/features/historical-data/components/LeadershipHistoryPage";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/leadership")({
  head: () => historyHead(t.history.tabs.leadership),
  component: LeadershipHistoryPage,
});
