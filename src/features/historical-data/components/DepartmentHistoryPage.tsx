import { useState } from "react";
import { t } from "@/i18n";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, DetailSection, Facts } from "./HistoryDetail";
import { historyFilterOptions, historyStatusOptions } from "./historyOptions";
import { filterDepartments, formatHistoryDate, yearLabel } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h = t.history;

export function DepartmentHistoryPage() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return <HistoricalWorkspace active="departments" filters={filters} setFilters={setFilters}>{({ data, calendar }) => {
    const rows = filterDepartments(data.departments, filters);
    const selected = data.departments.find((row) => row.id === selectedId);
    const options = historyFilterOptions(data);
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map((row) => row.year)}
        fields={["academicYear", "department", "status", "dates"]} options={{ ...options, status: historyStatusOptions("departments") }} />
      <Records headers={[h.department.title, h.department.department, h.department.type, h.education.year, h.department.date]} emptyTitle={h.noMatch} emptyHint={h.noMatchHint}
        rows={rows.map((row) => ({ id: row.id, onOpen: () => setSelectedId(row.id), cells: [row.title, h.department.names[row.department], h.department.types[row.type], yearLabel(row.academicYear, calendar), formatHistoryDate(row.date, calendar)] }))} />
      {selected && <HistoryDetail open title={`${h.department.detail}: ${selected.title}`} onClose={() => setSelectedId(null)}>
        <Facts items={[
          [h.department.title, selected.title], [h.department.department, h.department.names[selected.department]], [h.department.type, h.department.types[selected.type]],
          [h.education.year, yearLabel(selected.academicYear, calendar)], [h.department.date, formatHistoryDate(selected.date, calendar)], [h.department.participants, selected.participants],
        ]} />
        <DetailSection title={h.department.summary}><p className="rounded-lg bg-muted/50 p-3 text-sm leading-relaxed text-muted-foreground">{selected.summary}</p></DetailSection>
      </HistoryDetail>}
    </>;
  }}</HistoricalWorkspace>;
}
