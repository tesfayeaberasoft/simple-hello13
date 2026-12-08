import { Archive, Building2, CalendarRange, GraduationCap, UsersRound, Wallet } from "lucide-react";
import { t } from "@/i18n";
import type { HistoricalDataset } from "../types/historicalData";
import { historySummary } from "../rules/historicalRules";

const h = t.history;
export function HistoricalSummaryCards({ data }: { data: HistoricalDataset }) {
  const s = historySummary(data);
  const cards = [
    [h.summary.students, s.students, GraduationCap], [h.summary.years, s.years, CalendarRange], [h.summary.financial, s.financial, Wallet],
    [h.summary.leadership, s.leadership, UsersRound], [h.summary.departments, s.departments, Building2], [h.summary.documents, s.documents, Archive],
  ] as const;
  return <ul aria-label={h.period} className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
    {cards.map(([label, value, Icon]) => <li key={label} className="min-w-0 rounded-2xl border bg-card p-4 shadow-card">
      <Icon className="h-5 w-5 text-brand" aria-hidden />
      <p className="mt-3 text-2xl font-bold text-navy">{value.toLocaleString("am-ET")}</p>
      <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{label}</p>
    </li>)}
  </ul>;
}
