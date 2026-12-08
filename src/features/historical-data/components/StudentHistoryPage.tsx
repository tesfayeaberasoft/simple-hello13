import { useState } from "react";
import { t } from "@/i18n";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, DetailSection, Facts } from "./HistoryDetail";
import { historyFilterOptions, historyStatusOptions } from "./historyOptions";
import { filterStudents, formatHistoryDate, yearLabel } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h = t.history;

export function StudentHistoryPage() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return <HistoricalWorkspace active="students" filters={filters} setFilters={setFilters}>{({ data, calendar }) => {
    const rows = filterStudents(data.students, filters);
    const selected = data.students.find((row) => row.id === selectedId);
    const options = historyFilterOptions(data);
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map((row) => row.year)}
        fields={["academicYear", "division", "level", "className", "status", "dates"]} options={{ ...options, status: historyStatusOptions("students") }} />
      <Records headers={[h.student.name, h.student.id, h.student.registered, h.student.status, h.student.lastLevel]} emptyTitle={h.noMatch} emptyHint={h.noMatchHint}
        rows={rows.map((student) => ({ id: student.id, onOpen: () => setSelectedId(student.id), cells: [
          student.fullName, student.studentCode, formatHistoryDate(student.registrationDate, calendar), h.status[student.status], student.enrollments.at(-1)?.level ?? "—",
        ] }))} />
      {selected && <HistoryDetail open title={`${h.student.profile}: ${selected.fullName}`} onClose={() => setSelectedId(null)}>
        <Facts items={[[h.student.name, selected.fullName], [h.student.id, selected.studentCode], [h.student.registered, formatHistoryDate(selected.registrationDate, calendar)], [h.student.status, h.status[selected.status]]]} />
        <p className="text-sm leading-relaxed text-muted-foreground">{h.student.preserved}</p>
        <DetailSection title={h.student.enrollments}><ol className="space-y-3 border-s ps-4">
          {selected.enrollments.map((enrollment) => <li key={enrollment.academicYear} className="relative min-w-0 rounded-lg bg-muted/50 p-3 before:absolute before:-start-[1.35rem] before:top-4 before:h-2 before:w-2 before:rounded-full before:bg-brand">
            <p className="font-semibold text-navy">{yearLabel(enrollment.academicYear, calendar)}</p>
            <p className="mt-1 break-words text-sm text-muted-foreground">{enrollment.division} · {enrollment.level} · {enrollment.className}</p>
            {enrollment.promoted && <p className="mt-1 text-xs text-success">{h.education.progression}</p>}
          </li>)}
        </ol></DetailSection>
        {selected.statusChanges.length > 0 && <DetailSection title={h.student.statusChanges}><ul className="space-y-2">{selected.statusChanges.map((change) => <li key={`${change.date}-${change.to}`} className="rounded-lg bg-muted/50 p-3 text-sm">
          <p className="font-medium text-navy">{h.status[change.from]} → {h.status[change.to]}</p><p className="mt-1 text-muted-foreground">{formatHistoryDate(change.date, calendar)} · {change.note}</p>
        </li>)}</ul></DetailSection>}
        <DetailSection title={h.student.attendance}><Records detail={false} headers={[h.education.year, h.student.present, h.student.sessions]} rows={selected.attendance.map((row) => ({ id: String(row.academicYear), cells: [yearLabel(row.academicYear, calendar), row.present, row.total] }))} /></DetailSection>
        <DetailSection title={h.student.participation}><ul className="flex flex-wrap gap-2">{selected.participation.map((item) => <li key={item} className="rounded-full bg-accent px-3 py-1.5 text-xs text-accent-foreground">{item}</li>)}</ul></DetailSection>
      </HistoryDetail>}
    </>;
  }}</HistoricalWorkspace>;
}
