import { createFileRoute } from "@tanstack/react-router";
import { t } from "@/i18n";
import { DocumentArchives } from "@/features/historical-data/components/DocumentArchives";
import { historyHead } from "@/features/historical-data/routeMeta";

export const Route = createFileRoute("/$schoolSlug/_authed/history/documents")({
  head: () => historyHead(t.history.tabs.documents),
  component: DocumentArchives,
});
