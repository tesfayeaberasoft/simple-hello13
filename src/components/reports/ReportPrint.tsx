import { createPortal } from 'react-dom';
import { useEffect } from 'react';
import { formatReportCell, reportMetadata, triggerReportPrint } from '@/lib/report-export';
import type { ReportPayload } from '@/lib/rules/reports';
import { SchoolLogo } from '@/components/brand/SchoolLogo';
import { useTenantContext } from '@/context/tenant';

export function ReportPrint({ report, done }: { report:ReportPayload; done:()=>void }) {
  const school=useTenantContext()?.school;
  useEffect(()=>{
    let cancelled=false;
    const end=()=>done();window.addEventListener('afterprint',end);
    void document.fonts.ready.then(()=>{if(!cancelled)requestAnimationFrame(()=>{if(!cancelled)triggerReportPrint(report,()=>window.print());});});
    return()=>{cancelled=true;window.removeEventListener('afterprint',end);};
  },[report,done]);
  return createPortal(<article className="phase3-print report-print" lang="am"><header className="report-print-heading"><SchoolLogo schoolId={school?.id??''} reference={school?.logo_url??''} className="h-16 w-16"/><div><h1>{report.school}</h1><h2>{report.title}</h2></div></header><dl>{reportMetadata(report).slice(2).map(([label,value],i)=><div key={i}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><table><thead><tr>{report.headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{report.rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{formatReportCell(cell,report.calendar)}</td>)}</tr>)}</tbody></table></article>,document.body);
}