import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { YearClosing } from "@/features/historical-data/components/YearClosing";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/closing")({
  head: () => historyHead(t.history.tabs.closing),
  component: YearClosing,
});