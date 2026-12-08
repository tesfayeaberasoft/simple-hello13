import { useCallback, useState } from "react";
import { FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { Panel } from "@/components/common/Panel";
import { EmptyState } from "@/components/common/EmptyState";
import { ReadableSelect } from "@/components/common/ReadableSelect";
import { FilterBar } from "@/components/common/FilterBar";
import { Field } from "@/components/common/Field";
import { DateField } from "@/components/common/DateField";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useTenantContext } from "@/context/tenant";
import { ReportPrint } from "@/components/reports/ReportPrint";
import { deliverReport, formatReportCell, reportBlob } from "@/lib/report-export";
import { ethToIso, isoToEth } from "@/lib/ethiopian-calendar";
import type { ReportPayload } from "@/lib/rules/reports";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { buildHistoryReport, type HistoryReportFilter, type HistoryReportPeriod, type TimelineKind } from "../rules/timelineRules";
import { buildHistoryReportEvents } from "../rules/reportEvents";
import { formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const r = t.history.report, tl = t.history.timeline;
const SEGMENTS: Record<Exclude<HistoryReportPeriod, "custom">, number> = { monthly: 13, quarterly: 4, semiannual: 2, annual: 1 };

export function HistoricalReport() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [f, setF] = useState<HistoryReportFilter>(() => ({ period: "annual", year: isoToEth(new Date().toISOString().slice(0, 10)).year, segment: 1 }));
  const [printing, setPrinting] = useState<ReportPayload | null>(null);
  const done = useCallback(() => setPrinting(null), []);
  const school = useTenantContext()?.school?.schoolName ?? "";
  const changeCalendar = (next: HistoricalFilterState) => {
    if (next.calendar !== filters.calendar) {
      const validYear = Number.isInteger(f.year) && f.year >= 1900 && f.year <= 9990 ? f.year : isoToEth(new Date().toISOString().slice(0, 10)).year;
      const anchor = filters.calendar === "ethiopian" ? ethToIso({ year: validYear, month: 1, day: 1 }) : `${validYear}-01-01`;
      setF({ ...f, year: next.calendar === "ethiopian" ? isoToEth(anchor).year : Number(anchor.slice(0, 4)), segment: 1 });
    }
    setFilters(next);
  };
  return <HistoricalWorkspace active="report" filters={filters} setFilters={changeCalendar}>{({ data, calendar }) => {
    const report = buildHistoryReport(buildHistoryReportEvents(data), f, school, new Date().toISOString(), calendar);
    const ready = !!report?.rows.length;
    const excel = async () => {
      if (!report) return;
      try { await deliverReport(reportBlob(report), `${r.title}-${report.from}-${report.to}.xlsx`); toast.success(t.reports.exported); }
      catch { toast.error(t.reports.error); }
    };
    const periods: HistoryReportPeriod[] = ["monthly", "quarterly", "semiannual", "annual", "custom"];
    return <>
      <FilterBar>
        <ReadableSelect label={r.period} value={f.period} options={periods.map((p) => ({ id: p, name: p === "custom" ? r.custom : t.reports.periods[p] }))} onChange={(v) => setF({ ...f, period: v as HistoryReportPeriod, segment: 1 })} />
        {f.period === "custom" ? <>
          <Field label={t.history.filters.from}>{calendar === "ethiopian" ? <DateField value={f.from ?? ""} onChange={(v) => setF({ ...f, from: v })} optional /> : <Input aria-label={t.history.filters.from} type="date" value={f.from ?? ""} onChange={(e) => setF({ ...f, from: e.target.value })} />}</Field>
          <Field label={t.history.filters.to}>{calendar === "ethiopian" ? <DateField value={f.to ?? ""} onChange={(v) => setF({ ...f, to: v })} optional /> : <Input aria-label={t.history.filters.to} type="date" value={f.to ?? ""} onChange={(e) => setF({ ...f, to: e.target.value })} />}</Field>
        </> : <>
          <Field label={calendar === "ethiopian" ? r.year : r.yearGregorian}><Input aria-label={calendar === "ethiopian" ? r.year : r.yearGregorian} type="number" inputMode="numeric" min={1900} max={9990} value={f.year} onChange={(e) => setF({ ...f, year: Number(e.target.value) })} /></Field>
          {SEGMENTS[f.period] > 1 && <ReadableSelect label={r.segment} value={String(f.segment)} options={Array.from({ length: f.period === "monthly" && calendar === "gregorian" ? 12 : SEGMENTS[f.period] }, (_, i) => ({ id: String(i + 1), name: String(i + 1) }))} onChange={(v) => setF({ ...f, segment: Number(v) })} />}
        </>}
        <ReadableSelect label={tl.kind} value={f.kind ?? ""} options={[{ id: "", name: t.history.filters.all }, ...(Object.keys(tl.kinds) as TimelineKind[]).map((k) => ({ id: k, name: tl.kinds[k] }))]} onChange={(v) => { const { kind: _k, ...rest } = f; setF(v ? { ...rest, kind: v as TimelineKind } : rest); }} />
      </FilterBar>
      <Panel title={r.title}>
        <p className="mb-3 text-sm text-muted-foreground">{r.hint}</p>
        {!report ? <EmptyState title={r.invalid} /> : <>
          <div className="mb-4 grid min-w-0 gap-3 sm:flex sm:flex-wrap">
            <Button className="min-h-11" disabled={!ready} onClick={() => { toast.info(t.reports.printHint); setPrinting(report); }}><Printer className="h-4 w-4" />{t.reports.pdf}</Button>
            <Button variant="outline" className="min-h-11" disabled={!ready} onClick={() => void excel()}><FileSpreadsheet className="h-4 w-4" />{t.reports.excel}</Button>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">{formatHistoryDate(report.from, calendar)} — {formatHistoryDate(report.to, calendar)}</p>
          <dl className="mb-4 grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">{report.summary.map((s) => <div key={s.label} className="min-w-0 rounded-xl border bg-muted/30 p-3"><dt className="break-words text-xs text-muted-foreground">{s.label}</dt><dd className="mt-1 text-lg font-semibold text-navy">{s.value.toLocaleString("am-ET")}</dd></div>)}</dl>
          {!ready ? <EmptyState title={t.reports.empty} /> : <div className="min-w-0 overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[36rem] text-sm"><thead className="bg-muted/50 text-start"><tr>{report.headers.map((hd) => <th key={hd} className="px-3 py-2 text-start font-semibold">{hd}</th>)}</tr></thead>
              <tbody>{report.rows.map((row, i) => <tr key={i} className="border-t">{row.map((c, j) => <td key={j} className="break-words px-3 py-2 align-top">{formatReportCell(c, calendar)}</td>)}</tr>)}</tbody></table>
          </div>}
        </>}
      </Panel>
      {printing && <ReportPrint report={printing} done={done} />}
    </>;
  }}</HistoricalWorkspace>;
}
