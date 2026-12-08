import { useState } from "react";
import { t } from "@/i18n";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, DetailSection, Facts } from "./HistoryDetail";
import { historyFilterOptions, historyStatusOptions } from "./historyOptions";
import { filterLeadership, formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h = t.history;

export function LeadershipHistoryPage() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  return <HistoricalWorkspace active="leadership" filters={filters} setFilters={setFilters}>{({ data, calendar }) => {
    const rows = filterLeadership(data.leadership, filters);
    const selected = data.leadership.find((row) => row.id === selectedId);
    const options = historyFilterOptions(data);
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map((row) => row.year)}
        fields={["academicYear", "department", "status", "dates"]} options={{ ...options, status: historyStatusOptions("leadership") }} />
      <Records headers={[h.leadership.person, h.leadership.position, h.leadership.department, h.leadership.start, h.leadership.end]} emptyTitle={h.noMatch} emptyHint={h.noMatchHint}
        rows={rows.map((row) => ({ id: row.id, onOpen: () => setSelectedId(row.id), cells: [row.personName, row.position, h.department.names[row.department], formatHistoryDate(row.startDate, calendar), row.endDate ? formatHistoryDate(row.endDate, calendar) : h.leadership.ongoing] }))} />
      {selected && <HistoryDetail open title={`${h.leadership.detail}: ${selected.personName}`} onClose={() => setSelectedId(null)}>
        <Facts items={[
          [h.leadership.person, selected.personName], [h.leadership.position, selected.position], [h.leadership.department, h.department.names[selected.department]],
          [h.leadership.start, formatHistoryDate(selected.startDate, calendar)], [h.leadership.end, selected.endDate ? formatHistoryDate(selected.endDate, calendar) : h.leadership.ongoing],
          [h.leadership.meetings, `${selected.meetingsAttended} / ${selected.meetingsTotal}`],
        ]} />
        <DetailSection title={h.leadership.responsibilities}><ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed text-navy">{selected.responsibilities.map((item) => <li key={item}>{item}</li>)}</ul></DetailSection>
        {selected.structureChange && <DetailSection title={h.leadership.change}><p className="rounded-lg bg-muted/50 p-3 text-sm leading-relaxed text-muted-foreground">{selected.structureChange}</p></DetailSection>}
      </HistoryDetail>}
    </>;
  }}</HistoricalWorkspace>;
}
