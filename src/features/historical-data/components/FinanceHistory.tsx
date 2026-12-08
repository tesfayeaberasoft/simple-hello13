import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { formatETB, uuid } from "@/lib/format";
import { todayIso } from "@/lib/ethiopian-calendar";
import { submitOrQueue } from "@/lib/sync-queue";
import { Button } from "@/components/ui/button";
import { Editor, Pick, Records, Text } from "@/components/finance/ModuleUi";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalFilters } from "./HistoricalFilters";
import { HistoryDetail, DetailSection, Facts } from "./HistoryDetail";
import { HistoryStats } from "./HistoryStats";
import { financeCorrectionAllowed, filterFinance, financeTotals, financePeriods } from "../rules/part2Rules";
import { formatHistoryDate, yearLabel } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";
import type { FinanceHistoryRecord, HistoryWriteContext } from "../types/part2";

const h=t.history, f=h.finance;
export function FinanceHistory() {
  const [filters,setFilters]=useState<HistoricalFilterState>({calendar:"ethiopian"});
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [correction,setCorrection]=useState(false);
  const [period,setPeriod]=useState<"annual"|"quarterly"|"monthly">("annual");
  return <HistoricalWorkspace active="finance" filters={filters} setFilters={setFilters}>{({data,calendar,context})=>{
    const rows=filterFinance(data.finance??[],filters), totals=financeTotals(rows), selected=rows.find(r=>r.id===selectedId);
    const requests=(data.corrections??[]).filter(r=>rows.some(o=>o.id===r.originalId));
    const categories=[...new Set((data.finance??[]).map(r=>r.category))];
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={(data.financialYears??[]).map(y=>y.year)} fields={["financialYear","category","status","dates"]} options={{category:categories.map(v=>[v,v]),status:[["posted",f.posted],["pending",f.pending]]}} />
      <HistoryStats items={[[f.income,formatETB(totals.income)],[f.expense,formatETB(totals.expense)],[f.balance,formatETB(totals.balance)],[f.requests,requests.length]]}/>
      <section className="min-w-0 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-navy">{f.summaries}</h2><div className="flex flex-wrap gap-2">{(["annual","quarterly","monthly"] as const).map(p=><Button key={p} variant={period===p?"default":"outline"} aria-pressed={period===p} onClick={()=>setPeriod(p)}>{f[p]}</Button>)}</div></div>
      <Records headers={[h.period,f.income,f.expense,f.balance]} rows={financePeriods(rows,period).map(p=>({id:p.period,cells:[period==="annual"?yearLabel(p.year,calendar):`${period==="quarterly"?f.quarter:f.month} — ${formatHistoryDate(p.date,calendar)}`,formatETB(p.income),formatETB(p.expense),formatETB(p.balance)]}))} emptyTitle={h.noMatch}/></section>
      <Records headers={[f.description,f.amount,h.department.date,f.posted]} emptyTitle={h.noMatch} rows={rows.map(r=>({id:r.id,onOpen:()=>{setSelectedId(r.id);setCorrection(false);},cells:[r.description,formatETB(r.amount),formatHistoryDate(r.date,calendar),f[r.status]]}))}/>
      {requests.length>0 && <DetailSection title={f.requests}><Records headers={[f.reference,f.correction,f.amount,f.pending]} rows={requests.map(r=>({id:r.id,cells:[(data.finance??[]).find(o=>o.id===r.originalId)?.reference,f[r.kind],formatETB(r.amount),f.pending,r.reason]}))}/></DetailSection>}
      {selected && !correction && <HistoryDetail open title={selected.description} onClose={()=>setSelectedId(null)}><Facts items={[[f.reference,selected.reference],[f.category,selected.category],[h.filters.financialYear,yearLabel(selected.financialYear,calendar)],[f.amount,formatETB(selected.amount)],[f.income,selected.type==="income"?f.income:f.expense],[f.posted,f[selected.status]],[f.approvedBy,selected.approvedBy],[f.approvedAt,formatHistoryDate(selected.approvedAt,calendar)],[f.supporting,selected.supportingReference]]}/><p className="text-sm text-muted-foreground">{f.protected}</p>{financeCorrectionAllowed(context.role)&&selected.status==="posted"&&!requests.some(r=>r.originalId===selected.id)&&<Button onClick={()=>setCorrection(true)}>{f.correction}</Button>}</HistoryDetail>}
      {selected && correction && <CorrectionEditor original={selected} context={context} close={()=>setCorrection(false)}/>}
    </>;
  }}</HistoricalWorkspace>;
}
function CorrectionEditor({original,context,close}:{original:FinanceHistoryRecord;context:HistoryWriteContext;close:()=>void}) {
  const [kind,setKind]=useState<"reversal"|"adjustment">("reversal"),[reason,setReason]=useState(""),[amount,setAmount]=useState(String(original.amount)),[effect,setEffect]=useState<1|-1>(-1),[busy,setBusy]=useState(false);
  const submit=async()=>{setBusy(true);try{const result=await submitOrQueue({kind:"history_save",data:{kind:"correction",record:{id:uuid(),tenantId:context.tenantId,schoolSlug:context.schoolSlug,isSample:original.isSample,originalId:original.id,kind,amount:kind==="reversal"?original.amount:Number(amount),effect:kind==="reversal"?(original.type==="income"?-1:1):effect,reason,date:todayIso(),authorId:context.userId,status:"pending"}}},f.correction);if(result.ok){toast.success(f.pending);close();}else toast.error(result.error);}finally{setBusy(false);}};
  return <Editor title={f.correction} close={close} submit={submit} busy={busy}><p role="note" className="text-sm leading-relaxed text-muted-foreground">{f.validationNotice}</p><Pick label={f.correction} value={kind} onChange={v=>setKind(v==="adjustment"?"adjustment":"reversal")} options={[{id:"reversal",name:f.reversal},{id:"adjustment",name:f.adjustment}]}/>{kind==="adjustment"&&<><Text label={f.amount} type="number" min={0.01} step="0.01" required value={amount} onChange={setAmount}/><Pick label={f.adjustment} value={String(effect)} onChange={v=>setEffect(v==="1"?1:-1)} options={[{id:"1",name:f.increase},{id:"-1",name:f.decrease}]}/></>}<Text label={f.reason} required value={reason} onChange={setReason}/></Editor>;
}
