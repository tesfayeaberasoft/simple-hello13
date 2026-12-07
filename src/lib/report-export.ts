import * as XLSX from 'xlsx';
import type { ReportCalendar, ReportPayload } from './rules/reports';
import { formatEthiopianDateValue, formatGregDate } from './ethiopian-calendar';
import { t } from '@/i18n';

export function formatReportCell(value: string | number, calendar: ReportCalendar = 'ethiopian'): string | number {
  if (typeof value !== 'string') return value;
  const match = /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(value);
  if (!match) return value;
  const date = match[1] ?? value;
  return calendar === 'gregorian' ? formatGregDate(date) : formatEthiopianDateValue(date);
}

export function reportMetadata(p: ReportPayload): (string|number)[][] {
  const r=t.reports;
  const cell=(value:string|number)=>formatReportCell(value,p.calendar);
  return [[r.school,p.school],[r.title,p.title],[r.period,p.period],[r.range,`${cell(p.from)} — ${cell(p.to)}`],[r.generated,cell(p.generated)],[r.filters,p.filters],[r.dateBasis,p.dateBasis],...p.summary.map(s=>[s.label,s.value])];
}
export function reportWorkbook(p: ReportPayload): XLSX.WorkBook {
  if (!p.rows.length) throw new Error(t.reports.empty);
  const data=[...reportMetadata(p),[],p.headers,...p.rows.map(row=>row.map(cell=>formatReportCell(cell,p.calendar)))];
  const sheet=XLSX.utils.aoa_to_sheet(data);
  sheet['!cols']=p.headers.map((_,i)=>({wch:i===0?28:22}));
  sheet['!autofilter']={ref:XLSX.utils.encode_range({s:{r:reportMetadata(p).length+1,c:0},e:{r:data.length-1,c:p.headers.length-1}})};
  for(let row=0;row<data.length;row++)for(let col=0;col<(data[row]?.length??0);col++){
    const cell=sheet[XLSX.utils.encode_cell({r:row,c:col})] as XLSX.CellObject | undefined;
    if(cell?.t==='n')cell.z='#,##0.0;(#,##0.0);"-"';
    // aoa_to_sheet writes user strings as literal text, never spreadsheet formulas.
  }
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,sheet,t.reports.title.slice(0,31));
  return book;
}
export function reportBlob(p: ReportPayload): Blob {
  const bytes=XLSX.write(reportWorkbook(p),{type:'array',bookType:'xlsx',compression:true}) as ArrayBuffer;
  return new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export async function deliverReport(blob: Blob, filename: string) {
  const file=new File([blob],filename,{type:blob.type});
  if(matchMedia('(pointer: coarse)').matches&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file]});return;}catch(error){if(error instanceof DOMException&&error.name==='AbortError')return;}
  }
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function triggerReportPrint(p: ReportPayload, print: ()=>void): boolean {
  if(!p.rows.length)return false;
  print();return true;
}
