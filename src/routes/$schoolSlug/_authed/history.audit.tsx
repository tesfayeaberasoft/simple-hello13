import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { AuditLogPage } from "@/features/historical-data/components/AuditLogPage";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/audit")({
  head: () => historyHead(t.history.tabs.audit),
  component: AuditLogPage,
});