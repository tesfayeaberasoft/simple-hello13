import { useState } from "react";
import { t } from "@/i18n";
import { Panel } from "@/components/common/Panel";
import { EmptyState } from "@/components/common/EmptyState";
import { ReadableSelect } from "@/components/common/ReadableSelect";
import { Button } from "@/components/ui/button";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { buildTimeline, type TimelineKind } from "../rules/timelineRules";
import { filterDataset, formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const tl = t.history.timeline;
const PAGE = 40;

export function HistoryTimeline() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [kind, setKind] = useState<TimelineKind | "">("");
  const [limit, setLimit] = useState(PAGE);
  return <HistoricalWorkspace active="timeline" filters={filters} setFilters={setFilters}>{({ data, calendar }) => {
    const events = buildTimeline(filterDataset(data, filters)).filter((e) => (!kind || e.kind === kind) && (!filters.from || e.date >= filters.from) && (!filters.to || e.date.slice(0, 10) <= filters.to));
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map((y) => y.year)} fields={["academicYear", "dates"]} />
      <div className="max-w-xs"><ReadableSelect label={tl.kind} value={kind} options={[{ id: "", name: t.history.filters.all }, ...(Object.keys(tl.kinds) as TimelineKind[]).map((k) => ({ id: k, name: tl.kinds[k] }))]} onChange={(v) => setKind(v as TimelineKind | "")} /></div>
      <Panel title={tl.title}>
        <p className="mb-4 text-sm text-muted-foreground">{tl.hint}</p>
        {!events.length ? <EmptyState title={tl.empty} /> : <>
          <ol className="relative min-w-0 space-y-4 border-s-2 border-border ps-5">
            {events.slice(0, limit).map((e) => <li key={e.id} className="relative min-w-0">
              <span aria-hidden className="absolute -start-[1.72rem] top-1.5 h-3 w-3 rounded-full border-2 border-card bg-primary" />
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <p className="min-w-0 break-words font-semibold text-navy">{e.subject}</p>
                <time dateTime={e.date} className="shrink-0 text-xs text-muted-foreground">{formatHistoryDate(e.date, calendar)}</time>
              </div>
              <p className="mt-0.5 text-xs font-medium text-brand-deep">{tl.kinds[e.kind]}</p>
              <p className="mt-1 min-w-0 break-words text-sm leading-relaxed text-muted-foreground">{e.detail}</p>
            </li>)}
          </ol>
          {events.length > limit && <Button variant="outline" className="mt-4 min-h-11" onClick={() => setLimit(limit + PAGE)}>{tl.more}</Button>}
        </>}
      </Panel>
    </>;
  }}</HistoricalWorkspace>;
}
