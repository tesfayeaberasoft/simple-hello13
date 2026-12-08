import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { HistoricalReport } from "@/features/historical-data/components/HistoricalReport";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/report")({
  head: () => historyHead(t.history.tabs.report),
  component: HistoricalReport,
});
