import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { AssetHistory } from "@/features/historical-data/components/AssetHistory";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/assets")({
  head: () => historyHead(t.history.tabs.assets),
  component: AssetHistory,
});
