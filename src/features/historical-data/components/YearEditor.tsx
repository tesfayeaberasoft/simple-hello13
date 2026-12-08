import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { todayIso, academicYearDates, isoToEth } from "@/lib/ethiopian-calendar";
import { submitOrQueue } from "@/lib/sync-queue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/common/DateField";
import { Field } from "@/components/common/Field";
import { HistoryDetail } from "./HistoryDetail";
import { yearDefinitionId } from "../rules/part3Rules";
import type { HistoryWriteContext } from "../types/part2";
import type { CalendarType } from "../types/historicalData";
import type { PeriodKind } from "../types/part3";

export function YearEditor({ kind, context, calendar, close }: { kind: PeriodKind; context: HistoryWriteContext; calendar: CalendarType; close: () => void }) {
  const [year, setYear] = useState(isoToEth(todayIso()).year + 1);
  const defaults = academicYearDates(year);
  const [startDate, setStart] = useState(defaults.startDate);
  const [endDate, setEnd] = useState(defaults.calendarEndDate);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const result = await submitOrQueue({ kind: "history_save", data: { kind: "year", record: { id: yearDefinitionId(context, kind, year), tenantId: context.tenantId, schoolSlug: context.schoolSlug, isSample: false, kind, year, startDate, endDate } } }, t.history.closing.addYear);
      if (result.ok) { toast.success(result.queued ? t.history.closing.queued : t.history.closing.saved); close(); } else toast.error(result.error);
    } finally { setBusy(false); }
  };
  return <HistoryDetail open title={`${t.history.closing.addYear} — ${t.history.closing[kind]}`} onClose={close}>
    <Field label={t.history.closing.yearKey}><Input type="number" min={1900} max={2200} aria-label={t.history.closing.yearKey} value={year} onChange={e => setYear(Number(e.target.value))} /></Field>
    <Field label={t.history.closing.start}>{calendar === "ethiopian" ? <DateField value={startDate} onChange={setStart} /> : <Input type="date" aria-label={t.history.closing.start} value={startDate} onChange={e => setStart(e.target.value)} />}</Field>
    <Field label={t.history.closing.end}>{calendar === "ethiopian" ? <DateField value={endDate} onChange={setEnd} /> : <Input type="date" aria-label={t.history.closing.end} value={endDate} onChange={e => setEnd(e.target.value)} />}</Field>
    <Button disabled={busy || !startDate || !endDate || startDate >= endDate} onClick={() => void save()}>{t.actions.save}</Button>
  </HistoryDetail>;
}