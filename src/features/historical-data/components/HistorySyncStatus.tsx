import { CloudOff, RefreshCw, Wifi } from "lucide-react";
import { t } from "@/i18n";
import { useOnline } from "@/hooks/use-online";
import { readLastSync, unsyncedCount, useSyncQueue } from "@/lib/sync-queue";
import { formatHistoryDate } from "../rules/historicalRules";
import type { CalendarType } from "../types/historicalData";

const s = t.history.sync;

/** Shows connectivity, the active scope's last sync and counts of rows this role may already see. */
export function HistorySyncStatus({ cached, calendar }: { cached: number; calendar: CalendarType }) {
  const online = useOnline();
  const scopeKey = useSyncQueue((q) => q.scopeKey);
  const pending = useSyncQueue((q) => unsyncedCount(q.items));
  const last = readLastSync(scopeKey);
  const time = last ? `${formatHistoryDate(last, calendar)} · ${new Date(last).toLocaleTimeString("am-ET", { hour: "2-digit", minute: "2-digit" })}` : s.never;
  return <section aria-label={s.title} className="min-w-0 rounded-xl border bg-card p-3 text-sm">
    <dl className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
      <div className="min-w-0"><dt className="text-xs text-muted-foreground">{s.title}</dt>
        <dd className={online ? "mt-1 flex items-center gap-1.5 font-semibold text-success" : "mt-1 flex items-center gap-1.5 font-semibold text-destructive"}>
          {online ? <Wifi className="h-4 w-4 shrink-0" aria-hidden /> : <CloudOff className="h-4 w-4 shrink-0" aria-hidden />}{online ? s.online : s.offline}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-muted-foreground">{s.lastSync}</dt><dd className="mt-1 flex min-w-0 items-center gap-1.5 font-semibold text-navy"><RefreshCw className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-words">{time}</span></dd></div>
      <div className="min-w-0"><dt className="text-xs text-muted-foreground">{s.pending}</dt><dd className="mt-1 font-semibold text-navy">{pending.toLocaleString("am-ET")}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-muted-foreground">{s.cached}</dt><dd className="mt-1 font-semibold text-navy">{cached.toLocaleString("am-ET")}</dd></div>
    </dl>
    {!online && <p role="status" className="mt-2 text-xs leading-relaxed text-muted-foreground">{s.offlineNote}</p>}
  </section>;
}
