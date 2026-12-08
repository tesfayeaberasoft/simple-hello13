import { useState } from "react";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { t } from "@/i18n";
import { todayIso } from "@/lib/ethiopian-calendar";
import { submitOrQueue } from "@/lib/sync-queue";
import { useDb } from "@/stores/db";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoryDetail, DetailSection, Facts } from "./HistoryDetail";
import { HistoryStats } from "./HistoryStats";
import { advancePeriod, canApprovePeriod, canInitiateClose, canSeePeriod, canCreateYear, checksPass, MIN_REOPEN_REASON, periodFor, preCloseChecks, periodReportSnapshot } from "../rules/part3Rules";
import { YearEditor } from "./YearEditor";
import { financeTotals } from "../rules/part2Rules";
import { formatHistoryDate, yearLabel } from "../rules/historicalRules";
import type { HistoricalDataset, HistoricalFilterState } from "../types/historicalData";
import type { HistoryWriteContext } from "../types/part2";
import type { PeriodAction, PeriodKind, PeriodRecord } from "../types/part3";

const h = t.history, c = h.closing;
const NEXT_ACTION: Record<PeriodRecord["status"], PeriodAction> = { open: "initiated", reopened: "initiated", closing: "reviewed", reviewed: "closed", closed: "reopened" };

/** Guided academic / financial year closing with authorized reopening. */
export function YearClosing({ embedded = false }: { embedded?: boolean } = {}) {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [kind, setKind] = useState<PeriodKind | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  return <HistoricalWorkspace active="closing" embedded={embedded} filters={filters} setFilters={setFilters}>{({ data, calendar, context }) => {
    const kinds = (["academic", "financial"] as const).filter(k => canSeePeriod(k, context.role));
    const active = kind && kinds.includes(kind) ? kind : kinds[0];
    if (!active) return null;
    const definitions = active === "academic" ? data.academicYears : data.financialYears ?? [];
    const years = [...new Set(definitions.map(y => y.year))].sort((a, b) => b - a);
    const periods = years.map(y => periodFor(data, context, active, y));
    const pick = selected === null ? undefined : periods.find(p => p.year === selected);
    return <>
      <p className="text-sm leading-relaxed text-muted-foreground">{c.intro}</p>
      <p role="note" className="text-sm leading-relaxed text-muted-foreground">{c.localNotice}</p>
      {kinds.length > 1 && <div role="group" aria-label={c.year} className="flex flex-wrap gap-2">{kinds.map(k => <Button key={k} variant={active === k ? "default" : "outline"} aria-pressed={active === k} className="tap min-h-11" onClick={() => { setKind(k); setSelected(null); }}>{c[k]}</Button>)}</div>}
      <HistoryStats items={[[c.statuses.open, periods.filter(p => p.status !== "closed").length], [c.statuses.closed, periods.filter(p => p.status === "closed").length]]} />
      {canCreateYear(active, context.role) && <Button variant="outline" onClick={() => setAdding(true)}>{c.addYear}</Button>}
      <Records headers={[c.year, c.status, c.start, c.end, c.lastAction]} emptyTitle={h.noMatch} rows={periods.map(p => {
        const last = p.events.at(-1);
        const definition = definitions.find(y => y.year === p.year);
        return { id: String(p.year), onOpen: () => setSelected(p.year), cells: [yearLabel(p.year, calendar), c.statuses[p.status], formatHistoryDate(definition?.startDate, calendar), formatHistoryDate(definition?.endDate, calendar), last ? `${c.events[last.action]} — ${formatHistoryDate(last.at, calendar)}` : "—"] };
      })} />
      {adding && <YearEditor kind={active} context={context} calendar={calendar} close={() => setAdding(false)} />}
      {pick && <PeriodDialog key={`${pick.id}-${pick.revision}`} period={pick} data={data} context={context} calendar={calendar} close={() => setSelected(null)} />}
    </>;
  }}</HistoricalWorkspace>;
}

function PeriodDialog({ period, data, context, calendar, close }: { period: PeriodRecord; data: HistoricalDataset; context: HistoryWriteContext; calendar: HistoricalFilterState["calendar"]; close: () => void }) {
  const users = useDb(s => s.users);
  const [reason, setReason] = useState("");
  const [policyApproved, setPolicyApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const action = NEXT_ACTION[period.status];
  const checks = preCloseChecks(data, context, period.kind, period.year);
  const needsApprover = action === "closed" || action === "reopened";
  const allowed = needsApprover ? canApprovePeriod(context.role) : canInitiateClose(period.kind, context.role);
  const blocked = (action === "closed" || action === "reviewed") && !checksPass(checks);
  const reasonShort = action === "reopened" && reason.trim().length < MIN_REOPEN_REASON;
  const name = (id: string) => users.find(u => u.id === id)?.fullName ?? h.audit.unknownActor;
  const step = { open: 0, reopened: 0, closing: 1, reviewed: 3, closed: 4 }[period.status];
  const report = period.kind === "financial"
    ? (() => { const rows = (data.finance ?? []).filter(r => r.financialYear === period.year); const tot = financeTotals(rows); return [[c.records, rows.length], [h.finance.income, tot.income], [h.finance.expense, tot.expense], [h.finance.balance, tot.balance]] as [string, number][]; })()
    : (() => { const rows = data.education.filter(r => r.academicYear === period.year); const assessments = rows.flatMap(r => r.assessments); const avg = assessments.length ? Math.round(assessments.reduce((sum, r) => sum + r.average, 0) / assessments.length * 10) / 10 : 0; return [[c.classes, rows.length], [c.average, avg]] as [string, number][]; })();
  const submit = async () => {
    setBusy(true);
    try {
      const record = advancePeriod(period, action, context.userId, new Date().toISOString(), reason, policyApproved, action === "reviewed" ? periodReportSnapshot(data, context, period.kind, period.year) : undefined);
      const result = await submitOrQueue({ kind: "history_save", data: { kind: "period", record, expectedRevision: period.revision } }, c.actions[action]);
      if (result.ok) { toast.success(result.queued ? c.queued : c.saved); setReason(""); } else toast.error(result.error);
    } finally { setBusy(false); }
  };
  return <HistoryDetail open title={`${c[period.kind]} — ${yearLabel(period.year, calendar)}`} onClose={close}>
    <ol className="grid min-w-0 gap-2 sm:grid-cols-5">{c.steps.map((s, i) => <li key={s} className={`min-w-0 break-words rounded-lg border px-3 py-2 text-xs ${i < step || period.status === "closed" ? "border-primary bg-primary/10 font-semibold text-navy" : "border-border text-muted-foreground"}`}>{i + 1}. {s}</li>)}</ol>
    {period.status === "closed" && <p role="note" className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden />{c.lockedNote}</p>}
    <DetailSection title={c.checks}><ul className="space-y-2">{checks.map(ch => <li key={ch.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm"><span className="min-w-0 break-words">{c.checkNames[ch.key]}{ch.count > 0 && ch.key !== "noFinance" && ch.key !== "noEducation" ? ` (${ch.count})` : ""}</span><span className={`shrink-0 text-xs font-semibold ${ch.count === 0 ? "text-success" : ch.blocking ? "text-destructive" : "text-muted-foreground"}`}>{ch.count === 0 ? c.ok : ch.blocking ? c.blocking : c.warning}</span></li>)}</ul></DetailSection>
    <DetailSection title={c.report}><Facts items={report} /></DetailSection>
    <DetailSection title={c.history}>{period.events.length ? <ol className="space-y-2">{period.events.map((e, i) => <li key={i} className="min-w-0 rounded-lg border border-border px-3 py-2 text-sm"><p className="font-medium text-navy">{c.events[e.action]}</p><p className="break-words text-xs text-muted-foreground">{c.by}: {name(e.actorId)} · {c.at}: {formatHistoryDate(e.at, calendar)}{e.reason ? ` · ${e.reason}` : ""}</p></li>)}</ol> : <p className="text-sm text-muted-foreground">{c.noHistory}</p>}</DetailSection>
    {!allowed ? <p className="text-sm text-muted-foreground">{needsApprover ? c.approverOnly : h.errors.denied}</p> : <div className="space-y-3">
      {action === "reopened" && <div className="space-y-2"><Label htmlFor="reopen-reason">{c.reason}</Label><Textarea id="reopen-reason" value={reason} onChange={e => setReason(e.target.value)} /><p className="text-xs text-muted-foreground">{c.reopenHint}</p><div className="flex items-start gap-3"><Checkbox id="reopen-policy" checked={policyApproved} onCheckedChange={v => setPolicyApproved(v === true)} /><Label htmlFor="reopen-policy" className="min-w-0 break-words leading-relaxed">{c.policyApproval}</Label></div></div>}
      {blocked && <p role="alert" className="text-sm text-destructive">{h.errors.checks}</p>}
      <Button className="tap min-h-11 w-full whitespace-normal sm:w-auto" disabled={busy || blocked || reasonShort || action === "reopened" && !policyApproved} onClick={() => void submit()}>{c.actions[action]}</Button>
    </div>}
  </HistoryDetail>;
}
