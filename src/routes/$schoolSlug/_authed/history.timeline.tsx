import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { HistoryTimeline } from "@/features/historical-data/components/HistoryTimeline";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/timeline")({
  head: () => historyHead(t.history.tabs.timeline),
  component: HistoryTimeline,
});
