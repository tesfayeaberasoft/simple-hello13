import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { AttendanceHistory } from "@/features/historical-data/components/AttendanceHistory";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/attendance")({
  head: () => historyHead(t.history.tabs.attendance),
  component: AttendanceHistory,
});
