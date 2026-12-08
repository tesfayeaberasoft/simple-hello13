import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { FinanceHistory } from "@/features/historical-data/components/FinanceHistory";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/finance")({
  head: () => historyHead(t.history.tabs.finance),
  component: FinanceHistory,
});
