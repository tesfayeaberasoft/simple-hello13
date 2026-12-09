import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { t } from "@/i18n";
import { todayIso } from "@/lib/ethiopian-calendar";
import { useCurrentUser } from "@/hooks/use-session";
import { useDb } from "@/stores/db";
import { historicalRawData } from "@/features/historical-data/services/historicalDataService";
import { managedFinancialYears, periodFor, visibleFinancialPeriods } from "@/features/historical-data/rules/part3Rules";
import { yearLabel } from "@/features/historical-data/rules/historicalRules";
import type { PeriodKind, PeriodRecord } from "@/features/historical-data/types/part3";

/** Shows the same tenant-owned periods that operational writes and closing rules use. */
export function OperationalPeriodNotice({ kinds = ["academic"] }: { kinds?: PeriodKind[] }) {
  const db = useDb();
  const user = useCurrentUser();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!db.tenantId || !db.tenantSlug) return null;
  const context = { tenantId: db.tenantId, schoolSlug: db.tenantSlug, role: user?.role };
  const data = historicalRawData(context, db.historyMutations, db);
  const today = todayIso();
  const rows = kinds.flatMap<{ kind: PeriodKind; definition: { year: number } | undefined; period: PeriodRecord | undefined }>(kind => {
    if (kind === "financial") {
      const visible = visibleFinancialPeriods(data, context, now);
      return visible.length ? visible.map(row => ({ kind, ...row })) : managedFinancialYears(data, context).length ? [] : [{ kind, definition: undefined, period: undefined }];
    }
    const definitions = kind === "academic" ? data.academicYears : (data.financialYears ?? []);
    const own = definitions.filter(row => row.tenantId === context.tenantId && row.schoolSlug === context.schoolSlug);
    const definition = own.find(row => (!row.startDate || today >= row.startDate) && (!row.endDate || today <= row.endDate))
      ?? own.find(row => row.status === "active")
      ?? [...own].sort((a, b) => b.year - a.year)[0];
    const period = definition ? periodFor(data, context, kind, definition.year) : undefined;
    return [{ kind, definition, period }];
  });

  if (!rows.length) return null;
  return <section aria-label={t.history.closing.currentPeriods} className="mb-4 flex min-w-0 items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-card">
    <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
    <div className="grid min-w-0 gap-1 sm:grid-cols-2 sm:gap-x-6">
      {rows.map(({ kind, definition, period }) => <p key={`${kind}-${definition?.year ?? "none"}`} className="min-w-0 break-words">
        <span className="font-medium text-navy">{t.history.closing[kind]}: </span>
        <span>{definition ? yearLabel(definition.year, "ethiopian") : t.history.closing.notDefined}</span>
        {period && <span className={period.status === "closed" ? "font-medium text-destructive" : "font-medium text-success"}> · {kind === "financial" && period.status !== "closed" ? t.history.closing.openBadge : t.history.closing.statuses[period.status]}</span>}
      </p>)}
    </div>
  </section>;
}
