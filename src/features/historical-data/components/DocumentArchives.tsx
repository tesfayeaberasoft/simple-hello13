import { useState } from "react";
import { Plus, Download, Archive, FilePlus2 } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Records } from "@/components/finance/ModuleUi";
import { submitOrQueue } from "@/lib/sync-queue";
import { todayIso } from "@/lib/ethiopian-calendar";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, Facts, DetailSection } from "./HistoryDetail";
import { DocumentEditor } from "./DocumentEditor";
import { canManageArchive, filterDocuments } from "../rules/part2Rules";
import { downloadArchiveFile } from "../services/archiveFiles";
import { formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";
const h=t.history,d=h.document;
export function DocumentArchives() {
 const [filters,setFilters]=useState<HistoricalFilterState>({calendar:"ethiopian"}),[id,setId]=useState<string|null>(null),[editing,setEditing]=useState(false),[adding,setAdding]=useState(false),[confirming,setConfirming]=useState(false),[busy,setBusy]=useState(false);
 return <HistoricalWorkspace active="documents" filters={filters} setFilters={setFilters}>{({data,calendar,context})=>{
  const all=data.documents??[],rows=filterDocuments(all,filters),selected=rows.find(r=>r.id===id);
  const canAdd=["secretary","school_manager","manager","finance","finance_head"].includes(context.role??"") && !!context.userId;
  const archive=async()=>{if(!selected)return;setBusy(true);try{const result=await submitOrQueue({kind:"history_save",data:{kind:"document",record:{...selected,status:"archived",archivedBy:context.userId,archivedAt:todayIso()},expectedVersion:selected.versions.length}},d.archive);if(result.ok){toast.success(d.archived);setConfirming(false);}else toast.error(result.error);}finally{setBusy(false);}};
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-navy">{h.tabs.documents}</h2>{canAdd&&<Button onClick={()=>setAdding(true)}><Plus className="h-4 w-4"/>{d.add}</Button>}</div>
  <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map(r=>r.year)} fields={["department","documentType","status","dates"]} options={{department:[...new Set(all.map(r=>r.department))].map(v=>[v,h.department.names[v]]),documentType:Object.entries(d.types),status:[["active",d.active],["archived",d.archived]]}}/>
  <Records headers={[d.title,d.type,h.department.date,h.filters.status]} emptyTitle={h.noMatch} rows={rows.map(r=>({id:r.id,onOpen:()=>{setId(r.id);setEditing(false);setConfirming(false);},cells:[r.title,d.types[r.type],formatHistoryDate(r.date,calendar),d[r.status]]}))}/>
  {selected&&!editing&&<HistoryDetail open title={selected.title} onClose={()=>setId(null)}><Facts items={[[d.type,d.types[selected.type]],[h.filters.department,h.department.names[selected.department]],[h.department.date,formatHistoryDate(selected.date,calendar)],[h.filters.status,d[selected.status]],[d.confidential,selected.confidential?d.confidential:d.standard],[d.versions,selected.versions.length]]}/>
  <DetailSection title={d.versions}><ol className="space-y-4">{selected.versions.map(v=><li key={v.number} className="space-y-2 border-b pb-4"><h3 className="text-sm font-semibold text-navy">{d.version} {v.number} · {formatHistoryDate(v.date,calendar)}</h3><p className="break-words text-xs text-muted-foreground">{v.note} · {d.author}: {v.authorId}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-navy">{v.body}</p>{v.fileKey&&<Button variant="outline" className="h-auto min-h-11 whitespace-normal break-all" onClick={()=>void downloadArchiveFile(selected,v.number,context).catch(e=>toast.error(e instanceof Error?e.message:d.unavailable))}><Download className="h-4 w-4 shrink-0"/>{d.download} · {v.fileName}</Button>}</li>)}</ol></DetailSection>
  {!selected.sourceRecordId&&canManageArchive(selected,context)&&selected.status==="active"&&<div className="flex flex-wrap gap-3"><Button onClick={()=>setEditing(true)}><FilePlus2 className="h-4 w-4"/>{d.newVersion}</Button><Button variant="outline" onClick={()=>setConfirming(true)}><Archive className="h-4 w-4"/>{d.archive}</Button>{confirming&&<div role="alert" className="w-full space-y-3 border-t pt-3"><p className="text-sm">{d.archiveConfirm}</p><Button disabled={busy} onClick={()=>void archive()}>{d.archive}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirming(false)}>{t.actions.cancel}</Button></div>}</div>}</HistoryDetail>}
  {adding&&<DocumentEditor context={context} close={()=>setAdding(false)}/>}{selected&&editing&&<DocumentEditor original={selected} context={context} close={()=>setEditing(false)}/>}
  </>;
 }}</HistoricalWorkspace>;
}
