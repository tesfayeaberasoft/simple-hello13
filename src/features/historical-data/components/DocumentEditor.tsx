import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { uuid } from "@/lib/format";
import { todayIso } from "@/lib/ethiopian-calendar";
import { submitOrQueue } from "@/lib/sync-queue";
import { Editor, Text, Pick } from "@/components/finance/ModuleUi";
import { Field } from "@/components/common/Field";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { saveArchiveFile } from "../services/archiveFiles";
import type { ArchiveDocument, HistoryWriteContext } from "../types/part2";
import type { DepartmentKey } from "../types/historicalData";

const h=t.history,d=h.document;
export function DocumentEditor({context,original,close}:{context:HistoryWriteContext;original?:ArchiveDocument;close:()=>void}) {
 const [title,setTitle]=useState(original?.title??""),[body,setBody]=useState(original?.versions.at(-1)?.body??""),[note,setNote]=useState(""),[date,setDate]=useState(original?.date??todayIso()),[type,setType]=useState<ArchiveDocument["type"]>(original?.type??"minutes"),[department,setDepartment]=useState<DepartmentKey>(original?.department??(context.role==="finance"||context.role==="finance_head"?"finance":"secretary")),[confidential,setConfidential]=useState(original?.confidential??false),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false);
 const submit=async()=>{setBusy(true);try{
  const record:ArchiveDocument={id:original?.id??uuid(),tenantId:context.tenantId,schoolSlug:context.schoolSlug,isSample:false,title,date,type,department,confidential,status:"active",versions:[...(original?.versions??[]),{number:(original?.versions.length??0)+1,date:todayIso(),authorId:context.userId,note,body,fileKey:"",fileName:file?.name??""}]};
  if(file){const key=await saveArchiveFile(record,file,context);record.versions=record.versions.map((v,i)=>i===record.versions.length-1?{...v,fileKey:key}:v);}
  const result=await submitOrQueue({kind:"history_save",data:{kind:"document",record,expectedVersion:original?.versions.length??0}},d.add);
  if(result.ok){toast.success(d.saved);close();}else toast.error(result.error);
 }catch(error){toast.error(error instanceof Error?error.message:d.failed);}finally{setBusy(false);}};
 const departments=context.role==="finance"||context.role==="finance_head"?["finance" as const]:Object.keys(h.department.names).filter(v=>v!=="finance") as DepartmentKey[];
 return <Editor title={original?d.newVersion:d.add} close={close} submit={submit} busy={busy}>
 {!original&&<><Text label={d.title} required value={title} onChange={setTitle}/><Text label={h.department.date} type="date" required value={date} onChange={setDate}/><Pick label={d.type} value={type} onChange={v=>setType(v as ArchiveDocument["type"])} options={Object.entries(d.types).map(([id,name])=>({id,name}))}/><Pick label={h.filters.department} value={department} onChange={v=>setDepartment(v as DepartmentKey)} options={departments.map(id=>({id,name:h.department.names[id]}))}/><label className="flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={confidential} onCheckedChange={v=>setConfidential(v===true)}/>{d.confidential}</label></>}
 <Field label={d.body}><Textarea aria-label={d.body} value={body} onChange={e=>setBody(e.target.value)} rows={5}/></Field><Text label={d.note} required value={note} onChange={setNote}/><Field label={d.file}><Input type="file" aria-label={d.file} accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></Field>
 </Editor>;
}
