import { useState } from "react";
import { t } from "@/i18n";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, Facts, DetailSection } from "./HistoryDetail";
import { filterAssets } from "../rules/part2Rules";
import { academicYearOf, formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h=t.history,a=h.asset;
export function AssetHistory() {
 const [filters,setFilters]=useState<HistoricalFilterState>({calendar:"ethiopian"}),[id,setId]=useState<string|null>(null);
 return <HistoricalWorkspace active="assets" filters={filters} setFilters={setFilters}>{({data,calendar})=>{
  const all=data.assets??[],rows=filterAssets(all,filters),selected=rows.find(r=>r.id===id);
  return <><HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={[...new Set(all.map(r=>academicYearOf(r.date)))]} fields={["academicYear","department","category","status","dates"]} options={{department:[...new Set(all.map(r=>r.department))].map(d=>[d,h.department.names[d]]),category:[...new Set(all.map(r=>r.category))].map(c=>[c,c]),status:Object.entries(a.events)}}/>
  <Records headers={[a.name,a.event,a.quantity,h.department.date]} emptyTitle={h.noMatch} rows={rows.map(r=>({id:r.id,onOpen:()=>setId(r.id),cells:[r.assetName,a.events[r.event],r.quantity,formatHistoryDate(r.date,calendar)]}))}/>
  {selected&&<HistoryDetail open title={selected.assetName} onClose={()=>setId(null)}><Facts items={[[a.name,selected.assetName],[a.category,selected.category],[a.event,a.events[selected.event]],[a.quantity,selected.quantity],[a.holder,selected.holder],[a.condition,a.conditions[selected.condition]],[a.from,selected.from],[a.to,selected.to],[h.finance.reference,selected.reference],[a.note,selected.note]]}/><DetailSection title={a.timeline}><ol className="space-y-3 border-l-2 border-border-warm pl-4">{all.filter(r=>r.assetId===selected.assetId).sort((a,b)=>a.date.localeCompare(b.date)).map(r=><li key={r.id} className="min-w-0"><p className="break-words text-sm font-medium text-navy">{a.events[r.event]} · {r.quantity}</p><p className="break-words text-xs text-muted-foreground">{formatHistoryDate(r.date,calendar)} · {r.holder}</p></li>)}</ol></DetailSection></HistoryDetail>}
  </>;
 }}</HistoricalWorkspace>;
}
