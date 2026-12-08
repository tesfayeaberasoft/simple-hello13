import { createFileRoute } from "@tanstack/react-router";
import { HistoricalDashboard } from "@/features/historical-data/components/HistoricalDashboard";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/")({
  head: () => historyHead(),
  component: HistoricalDashboard,
});