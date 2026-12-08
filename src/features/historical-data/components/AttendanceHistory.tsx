import { useState } from "react";
import { t } from "@/i18n";
import { Records } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, Facts, DetailSection } from "./HistoryDetail";
import { HistoryStats } from "./HistoryStats";
import { filterAttendance, attendanceStats } from "../rules/part2Rules";
import { formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h=t.history,a=h.attendance;
export function AttendanceHistory() {
 const [filters,setFilters]=useState<HistoricalFilterState>({calendar:"ethiopian"}),[id,setId]=useState<string|null>(null);
 return <HistoricalWorkspace active="attendance" filters={filters} setFilters={setFilters}>{({data,calendar})=>{
  const all=data.attendance??[],rows=filterAttendance(all,filters),stats=attendanceStats(rows),selected=rows.find(r=>r.id===id);
  const unique=(key:"division"|"level"|"className")=>[...new Set(all.map(r=>r[key]))].filter(Boolean).map(v=>[v,v] as [string,string]);
  return <><HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={[...new Set(all.map(r=>r.academicYear))]} fields={["academicYear","personType","department","division","level","className","status","dates"]} options={{division:unique("division"),level:unique("level"),className:unique("className"),department:[...new Set(all.map(r=>r.department))].map(d=>[d,h.department.names[d]]),personType:(["student","teacher","member"] as const).map(v=>[v,a[v]]),status:(["present","absent","late","excused"] as const).map(v=>[v,a[v]])}}/>
  <HistoryStats items={[[a.total,stats.total],[a.present,stats.present],[a.absent,stats.absent],[a.rate,`${stats.rate}%`],[a.inactive,stats.inactive]]}/>
  <div className="grid min-w-0 gap-5 xl:grid-cols-2"><DetailSection title={a.frequent}><Records headers={[a.person,a.absent,a.total]} emptyTitle={h.noMatch} rows={stats.people.filter(p=>p.absent>0).map((p,i)=>({id:String(i),cells:[p.name,p.absent,p.total]}))}/></DetailSection><DetailSection title={a.trends}><Records headers={[h.period,a.rate]} emptyTitle={h.noMatch} rows={stats.trends.map(r=>({id:r.month,cells:[formatHistoryDate(r.date,calendar),`${r.rate}%`]}))}/></DetailSection></div>
  <Records headers={[a.person,h.filters.personType,h.department.date,h.filters.status]} emptyTitle={h.noMatch} rows={rows.map(r=>({id:r.id,onOpen:()=>setId(r.id),cells:[r.personName,a[r.personType],formatHistoryDate(r.date,calendar),a[r.status]]}))}/>
  {selected&&<HistoryDetail open title={selected.personName} onClose={()=>setId(null)}><Facts items={[[a.person,selected.personName],[h.student.id,selected.personId],[h.filters.personType,a[selected.personType]],[h.department.date,formatHistoryDate(selected.date,calendar)],[h.filters.status,a[selected.status]],[h.filters.department,h.department.names[selected.department]],[h.filters.division,selected.division],[h.filters.level,selected.level],[h.filters.className,selected.className],[a.memberStatus,h.status[selected.memberStatus]]]}/></HistoryDetail>}
  </>;
 }}</HistoricalWorkspace>;
}
