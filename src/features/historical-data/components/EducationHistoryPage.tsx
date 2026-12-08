import { useState } from "react";
import { t } from "@/i18n";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, DetailSection, Facts } from "./HistoryDetail";
import { historyFilterOptions } from "./historyOptions";
import { filterEducation, formatHistoryDate, yearLabel } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h = t.history;

export function EducationHistoryPage() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return <HistoricalWorkspace active="education" filters={filters} setFilters={setFilters}>{({ data, calendar }) => {
    const rows = filterEducation(data.education, filters);
    const selected = data.education.find((row) => row.id === selectedId);
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map((row) => row.year)}
        fields={["academicYear", "division", "level", "className", "dates"]} options={historyFilterOptions(data)} />
      <Records headers={[h.education.year, h.education.className, h.education.teacher, h.education.subject, h.education.passRate]} emptyTitle={h.noMatch} emptyHint={h.noMatchHint}
        rows={rows.map((row) => ({ id: row.id, onOpen: () => setSelectedId(row.id), cells: [yearLabel(row.academicYear, calendar), row.className, row.teacher, row.subject, `${row.passRate}%`] }))} />
      {selected && <HistoryDetail open title={`${h.education.detail}: ${selected.className}`} onClose={() => setSelectedId(null)}>
        <Facts items={[
          [h.education.year, yearLabel(selected.academicYear, calendar)], [h.filters.division, selected.division], [h.filters.level, selected.level],
          [h.education.teacher, selected.teacher], [h.education.subject, selected.subject], [h.education.schedule, selected.schedule],
          [h.education.lessons, selected.lessonsCovered], [h.education.passRate, `${selected.passRate}%`], [h.education.top, selected.topStudent],
          [h.education.progression, `${selected.promotedCount} / ${selected.enrolledCount}`],
        ]} />
        <DetailSection title={h.education.assessments}><Records detail={false} headers={[h.department.title, h.department.date, h.education.average]} rows={selected.assessments.map((assessment) => ({ id: assessment.name, cells: [assessment.name, formatHistoryDate(assessment.date, calendar), assessment.average] }))} /></DetailSection>
        {selected.teacherChanges.length > 0 && <DetailSection title={h.education.teacherChanges}><ul className="space-y-2">{selected.teacherChanges.map((change) => <li key={change.date} className="rounded-lg bg-muted/50 p-3 text-sm">
          <p className="font-medium text-navy">{change.from} → {change.to}</p><p className="mt-1 text-muted-foreground">{formatHistoryDate(change.date, calendar)}</p>
        </li>)}</ul></DetailSection>}
      </HistoryDetail>}
    </>;
  }}</HistoricalWorkspace>;
}
