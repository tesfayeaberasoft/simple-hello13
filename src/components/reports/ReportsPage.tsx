import { useCallback, useState } from 'react';
import { FileSpreadsheet, Printer, BarChart3, FilterX, Database } from 'lucide-react';
import { toast } from 'sonner';
import { useDb } from '@/stores/db';
import { useCurrentUser } from '@/hooks/use-session';
import { useTenantContext } from '@/context/tenant';
import { t } from '@/i18n';
import { REPORT_KINDS, reportDepartments, buildReport, defaultReportFilter, type ReportDepartment, type ReportFilter, type ReportKind, type ReportPeriod, type ReportPayload } from '@/lib/rules/reports';
import { isDemoTenant } from '@/lib/rules/tenant-data';
import { deliverReport, formatReportCell, reportBlob } from '@/lib/report-export';
import { ReportPrint } from './ReportPrint';
import { PageHeader } from '@/components/common/PageHeader';
import { Field } from '@/components/common/Field';
import { RequirePerm } from '@/components/common/RequirePerm';
import { FilterBar } from '@/components/common/FilterBar';
import { Records, selectClass } from '@/components/finance/ModuleUi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatEthiopianDateShort } from '@/lib/ethiopian-calendar';

const r=t.reports;
export function ReportsPage({ department }: { department?:ReportDepartment }) {
  return <RequirePerm perm="reports.view"><Reports {...(department?{department}:{})}/></RequirePerm>;
}
function Reports({department}:{department?:ReportDepartment}) {
  const db=useDb(),user=useCurrentUser(),tenant=useTenantContext();
  const allowed=reportDepartments(user?.role).filter(d=>!department||d===department);
  const [f,setF]=useState<ReportFilter>(()=>defaultReportFilter(db,department??allowed[0]??'membership',REPORT_KINDS[department??allowed[0]??'membership'][0]??'students',new Date().toISOString(),'ethiopian'));
  const [printing,setPrinting]=useState<ReportPayload|null>(null);
  const done=useCallback(()=>setPrinting(null),[]);
  const selected=allowed.includes(f.department)?f.department:allowed[0];
  const filter=selected?{...f,department:selected,kind:REPORT_KINDS[selected].includes(f.kind)?f.kind:REPORT_KINDS[selected][0]??'students'}:f;
  const report=tenant?.school?buildReport(db,user??undefined,{tenantId:tenant.school.id,slug:tenant.slug},filter,new Date().toISOString()):null;
  const classApplicable=['students','scores','membershipAttendance','teacherAttendance','card','message'].includes(filter.kind);
  const statusOptions: Record<string,string>=filter.kind==='students'||filter.kind==='scores'?t.phase2.membership.statuses:filter.kind.endsWith('Attendance')?{present:t.attendance.present,absent:t.attendance.absent,late:t.attendance.late}:filter.kind==='transactions'?t.finance.statuses:filter.kind==='inventory'?t.assets.conditions:filter.kind==='issues'?t.assets.issueStatuses:filter.kind==='maintenance'?{in_progress:t.assets.inProgress,completed:t.assets.completed}:filter.kind==='projects'||filter.kind==='progressReports'?{planned:t.community.planned,active:t.community.active,completed:t.community.completed,on_hold:t.community.on_hold}:t.phase3.statuses;
  const changeDepartment=(d:ReportDepartment)=>setF({...f,department:d,kind:REPORT_KINDS[d][0]??'students',status:'',classId:'',levelId:''});
  const selector=(label:string,value:string,options:[string,string][],change:(value:string)=>void)=><Field label={label}><select aria-label={label} className={selectClass} value={value} onChange={e=>change(e.target.value)}>{options.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></Field>;
  const ready=!!report?.rows.length;
  const clear=()=>setF(defaultReportFilter(useDb.getState(),filter.department,filter.kind,new Date().toISOString(),'ethiopian'));
  const canRestore=isDemoTenant(tenant?.slug)&&!!user?.active&&user.tenantId===tenant?.school?.id&&(user.role==='manager'||user.role==='school_manager');
  const restore=()=>{ if(db.restoreReportDemo()){clear();toast.success(r.restored);}else toast.error(r.noAccess); };
  const excel=()=>{if(!report||!ready)return;try{void deliverReport(reportBlob(report),`${tenant?.slug??''}-${filter.kind}-${formatEthiopianDateShort(report.from).replace(/\//g,'-').replace(/\s/g,'')}-${formatEthiopianDateShort(report.to).replace(/\//g,'-').replace(/\s/g,'')}.xlsx`).then(()=>toast.success(r.exported)).catch(()=>toast.error(r.error));}catch{toast.error(r.error);}};
  return <div className="min-w-0 space-y-5 pb-24 md:pb-6"><PageHeader title={r.title} icon={BarChart3} actions={<><Button className="tap h-auto min-h-11 whitespace-normal" disabled={!ready} onClick={()=>{if(report&&ready){toast.info(r.printHint);setPrinting(report);}}}><Printer className="h-4 w-4 shrink-0"/>{r.pdf}</Button><Button className="tap h-auto min-h-11 whitespace-normal" variant="outline" disabled={!ready} onClick={excel}><FileSpreadsheet className="h-4 w-4 shrink-0"/>{r.excel}</Button></>}/>
    {!selected?<p role="alert">{r.noAccess}</p>:<>
      <FilterBar><div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {selector(r.department,filter.department,allowed.map(d=>[d,r.departments[d]]),v=>changeDepartment(v as ReportDepartment))}
        {selector(r.category,filter.kind,REPORT_KINDS[filter.department].map(k=>[k,r.kinds[k]]),v=>setF({...f,kind:v as ReportKind,status:'',classId:'',levelId:''}))}
        {selector(r.period,f.period,Object.entries(r.periods),v=>setF({...f,period:v as ReportPeriod,segment:1}))}
        <Field label={r.year}><Input aria-label={r.year} className="tap" type="number" min={1} max={9990} value={f.year||''} onChange={e=>setF({...f,year:Number(e.target.value)})}/></Field>
        {f.period!=='annual'&&selector(r.segment,String(f.segment),Array.from({length:f.calendar==='ethiopian'&&f.period==='monthly'?13:{monthly:12,quarterly:4,semiannual:2,annual:1}[f.period]},(_,i)=>[String(i+1),String(i+1)]),v=>setF({...f,segment:Number(v)}))}
        {classApplicable&&selector(r.class,f.classId,[['',r.all],...db.classes.map(c=>[c.id,c.name] as [string,string])],v=>setF({...f,classId:v,levelId:''}))}
        {classApplicable&&f.classId&&selector(r.level,f.levelId,[['',r.all],...(db.classes.find(c=>c.id===f.classId)?.sublevels??[]).map(l=>[l.id,l.name] as [string,string])],v=>setF({...f,levelId:v}))}
        {selector(r.status,f.status,[['',r.all],...Object.entries(statusOptions)],v=>setF({...f,status:v}))}
      </div></FilterBar>
      {report?<><section className="border-y py-4"><h2 className="break-words text-lg font-semibold">{report.title}</h2><p className="mt-1 text-sm text-muted-foreground">{report.period} · {formatReportCell(report.from)} — {formatReportCell(report.to)}</p><p className="mt-1 break-words text-xs text-muted-foreground">{report.dateBasis}</p><dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">{report.summary.map(s=><div key={s.label} className="min-w-0"><dt className="break-words text-xs text-muted-foreground">{s.label}</dt><dd className="break-all text-2xl font-semibold text-foreground">{s.value.toLocaleString('am-ET')}</dd></div>)}</dl></section><section aria-label={r.preview}><Records headers={report.headers} list={[0,1,2,3]} emptyTitle={r.empty} rows={report.rows.map((row,i)=>({id:String(i),cells:row.map(formatReportCell)}))}/></section></>:<p role="alert">{t.validation.required}</p>}
      {!ready&&<div className="space-y-3 border-t py-4"><p className="text-sm text-muted-foreground" role="status">{r.empty}</p><div className="flex flex-wrap gap-2"><Button variant="outline" className="tap h-auto min-h-11 whitespace-normal" onClick={clear}><FilterX className="h-4 w-4 shrink-0"/>{r.clearFilters}</Button>{canRestore&&<Button className="tap h-auto min-h-11 whitespace-normal" onClick={restore}><Database className="h-4 w-4 shrink-0"/>{r.restoreSamples}</Button>}</div></div>}
    </>}{printing&&<ReportPrint report={printing} done={done}/>}</div>;
}