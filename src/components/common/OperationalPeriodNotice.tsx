import { CalendarDays } from "lucide-react";
import { t } from "@/i18n";
import { todayIso } from "@/lib/ethiopian-calendar";
import { useCurrentUser } from "@/hooks/use-session";
import { useDb } from "@/stores/db";
import { historicalRawData } from "@/features/historical-data/services/historicalDataService";
import { periodFor } from "@/features/historical-data/rules/part3Rules";
import { yearLabel } from "@/features/historical-data/rules/historicalRules";
import type { PeriodKind } from "@/features/historical-data/types/part3";

/** Shows the same tenant-owned periods that operational writes and closing rules use. */
export function OperationalPeriodNotice({ kinds = ["academic"] }: { kinds?: PeriodKind[] }) {
  const db = useDb();
  const user = useCurrentUser();
  if (!db.tenantId || !db.tenantSlug) return null;
  const context = { tenantId: db.tenantId, schoolSlug: db.tenantSlug, role: user?.role };
  const data = historicalRawData(context, db.historyMutations, db);
  const today = todayIso();
  const rows = kinds.map(kind => {
    const definitions = kind === "academic" ? data.academicYears : (data.financialYears ?? []);
    const own = definitions.filter(row => row.tenantId === context.tenantId && row.schoolSlug === context.schoolSlug);
    const definition = own.find(row => (!row.startDate || today >= row.startDate) && (!row.endDate || today <= row.endDate))
      ?? own.find(row => row.status === "active")
      ?? [...own].sort((a, b) => b.year - a.year)[0];
    const period = definition ? periodFor(data, context, kind, definition.year) : undefined;
    return { kind, definition, period };
  });

  return <section aria-label={t.history.closing.currentPeriods} className="mb-4 flex min-w-0 items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-card">
    <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
    <div className="grid min-w-0 gap-1 sm:grid-cols-2 sm:gap-x-6">
      {rows.map(({ kind, definition, period }) => <p key={kind} className="min-w-0 break-words">
        <span className="font-medium text-navy">{t.history.closing[kind]}: </span>
        <span>{definition ? yearLabel(definition.year, "ethiopian") : t.history.closing.notDefined}</span>
        {period && <span className={period.status === "closed" ? "font-medium text-destructive" : "text-muted-foreground"}> · {t.history.closing.statuses[period.status]}</span>}
      </p>)}
    </div>
  </section>;
}
