import type { Role, User } from '@/types/models';
import type { DbData } from '@/stores/db';
import { can } from '@/lib/permissions';
import { attendanceSource } from './attendance';
import { rankClass } from './education';
import { availableQuantity } from './assets';
import { countsTowardBalance } from './finance';
import { moduleKinds } from './phase3';
import { t } from '@/i18n';
import { daysInEthMonth, ethToIso, toEthiopian } from '@/lib/ethiopian-calendar';

export type ReportDepartment = keyof typeof t.reports.departments;
export type ReportKind = keyof typeof t.reports.kinds;
export type ReportPeriod = keyof typeof t.reports.periods;
export const REPORT_KINDS: Record<ReportDepartment, ReportKind[]> = {
  membership: ['students','membershipAttendance'], education: ['scores','teacherAttendance'], finance: ['transactions'], assets: ['inventory','issues','maintenance'],
  development: ['projects','progressReports'], mezmur: ['song','practice','media'], arts: ['program','rehearsal'], communication: ['message'], secretary: ['meeting','minutes','document','card'],
};
export function reportDepartments(role: Role | undefined): ReportDepartment[] {
  if (!can(role, 'export_reports')) return [];
  if (role === 'manager' || role === 'school_manager') return Object.keys(REPORT_KINDS) as ReportDepartment[];
  const map: Partial<Record<Role, ReportDepartment>> = { membership_head:'membership', education_head:'education', finance_head:'finance', finance:'finance', asset_head:'assets', asset:'assets', development_head:'development', development:'development', mezmur_head:'mezmur', mezmur:'mezmur', arts_head:'arts', communication_head:'communication', secretary:'secretary' };
  const department = role ? map[role] : undefined;
  return department ? [department] : [];
}
export type ReportCalendar = 'gregorian' | 'ethiopian';
export function reportWindow(period: ReportPeriod, year: number, segment: number, calendar: ReportCalendar = 'gregorian') {
  const months = { monthly:1, quarterly:3, semiannual:6, annual:12 }[period];
  const segments = calendar === 'ethiopian' && period === 'monthly' ? 13 : 12 / months;
  if (!Number.isInteger(year) || year < 1900 || year > (calendar === 'ethiopian' ? 9990 : 9999) || !Number.isInteger(segment) || segment < 1 || segment > segments) return null;
  if (calendar === 'ethiopian') {
    const first = (segment - 1) * months + 1;
    const last = period === 'annual' || (period !== 'monthly' && segment === segments) ? 13 : first + months - 1;
    return { from: ethToIso({ year, month:first, day:1 }), to: ethToIso({ year, month:last, day:daysInEthMonth(year,last) }), label:t.reports.periods[period] };
  }
  const start = new Date(Date.UTC(year, (segment - 1) * months, 1));
  const end = new Date(Date.UTC(year, segment * months, 0));
  return { from:start.toISOString().slice(0,10), to:end.toISOString().slice(0,10), label:t.reports.periods[period] };
}
export interface ReportFilter { department: ReportDepartment; kind: ReportKind; period: ReportPeriod; year: number; segment: number; classId: string; levelId: string; status: string; calendar?: ReportCalendar; }
export interface ReportPayload { title: string; school: string; period: string; from: string; to: string; generated: string; filters: string; dateBasis: string; headers: string[]; rows: (string|number)[][]; summary: { label:string; value:number }[]; calendar?: ReportCalendar; }
export type ReportData = DbData & { tenantId: string | null; tenantSlug: string | null };
/** Gregorian storage dates, including ISO timestamps and unpadded dates, compare without timezone drift. */
export function normalizeReportDate(value: string): string | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}
export function reportDates(db: DbData, kind: ReportKind): string[] {
  if (kind === 'students') return db.students.map(s => s.joinDate);
  if (kind.endsWith('Attendance')) return db.attendanceSessions.filter(s => attendanceSource(s) === (kind === 'membershipAttendance' ? 'membership' : 'teacher')).map(s => s.date);
  if (kind === 'scores') return db.academicYears.filter(y => db.assessments.some(a => a.academicYearId === y.id)).flatMap(y => [y.startDate, y.endDate]);
  if (kind === 'transactions') return db.transactions.map(r => r.date);
  if (kind === 'inventory') return db.assets.map(r => r.acquiredDate);
  if (kind === 'issues') return db.assetIssues.map(r => r.issueDate);
  if (kind === 'maintenance') return db.assetMaintenance.map(r => r.date);
  if (kind === 'projects') return db.devProjects.map(r => r.startDate);
  if (kind === 'progressReports') return db.progressReports.map(r => r.date);
  return db.phase3Records.filter(r => r.kind === kind).map(r => r.kind === 'card' ? r.issueDate || r.date || r.createdAt : r.date || r.issueDate || r.createdAt);
}
export function defaultReportFilter(db: DbData, department: ReportDepartment, kind: ReportKind, now: string, calendar: ReportCalendar = 'gregorian'): ReportFilter {
  const dates = reportDates(db, kind).flatMap(d => { const date = normalizeReportDate(d); return date ? [date] : []; }).sort();
  // Prefer the current year when it contains data; otherwise choose the latest recorded year.
  const current = normalizeReportDate(now) ?? '2026-11-22';
  const date = dates.find(d => d.slice(0, 4) === current.slice(0, 4)) ?? dates.at(-1) ?? current;
  const year = Number(date.slice(0, 4));
  return { department, kind, period:'annual', year:calendar === 'ethiopian' ? toEthiopian(year, Number(date.slice(5,7)), Number(date.slice(8,10))).year : year, segment:1, classId:'', levelId:'', status:'', calendar };
}
/** Authorization precedes querying; consumers receive only the allowed, filtered export payload. */
export function buildReport(db: ReportData, user: User | undefined, scope: { tenantId:string; slug:string }, f: ReportFilter, generated: string): ReportPayload | null {
  const w = reportWindow(f.period,f.year,f.segment,f.calendar);
  if (!user || !user.active || db.tenantId !== scope.tenantId || db.tenantSlug !== scope.slug || user.tenantId !== scope.tenantId || (user.schoolSlug && user.schoolSlug !== scope.slug) || !reportDepartments(user.role).includes(f.department) || !REPORT_KINDS[f.department].includes(f.kind) || !w) return null;
  if (f.classId && !db.classes.some(c=>c.id===f.classId)) return null;
  if (f.levelId && !db.classes.find(c=>c.id===f.classId)?.sublevels?.some(l=>l.id===f.levelId)) return null;
  const r=t.reports;
  const inDate=(date:string)=>{ const normalized=normalizeReportDate(date); return normalized !== null && normalized>=w.from && normalized<=w.to; };
  const inClass=(classId:string,level?:string)=> (!f.classId||classId===f.classId) && (!f.levelId||level===f.levelId);
  const inStatus=(status:string)=>!f.status||status===f.status;
  // Untagged rows belong to this dataset (db.tenantId is checked above); tagged rows must match.
  const own=(tenant?:string)=>!tenant || tenant===scope.tenantId;
  const students=db.students.filter(s=>own(s.tenantId));
  const student=(id:string)=>students.find(s=>s.id===id);
  const className=(id:string)=>db.classes.find(c=>c.id===id)?.name??r.all;
  const levelName=(classId:string,id?:string)=>db.classes.find(c=>c.id===classId)?.sublevels?.find(l=>l.id===id)?.name??r.all;
  const statusLabel=(status:string)=>({...t.phase2.membership.statuses,present:t.attendance.present,absent:t.attendance.absent,late:t.attendance.late,...t.finance.statuses,...t.assets.conditions,...t.assets.issueStatuses,on_hold:t.community.on_hold,...t.phase3.statuses} as Record<string,string>)[status]??status;
  let headers:string[]=[]; let rows:(string|number)[][]=[]; let summary:{label:string;value:number}[]=[];
  if(f.kind==='students') {
    headers=[r.code,r.name,r.class,r.level,r.date,r.status];
    // Enrolled students belong to the academic year overlapping the window (one row each, that year's class); unenrolled fall back to join date.
    const years=db.academicYears.filter(y=>{const a=normalizeReportDate(y.startDate),b=normalizeReportDate(y.endDate);return a!==null&&b!==null&&a<=w.to&&b>=w.from;}).sort((a,b)=>b.startDate.localeCompare(a.startDate));
    rows=students.flatMap(s=>{
      const enrollments=s.enrollments??[];
      const placement=enrollments.length?years.map(y=>enrollments.find(e=>e.academicYearId===y.id)).find(Boolean):(inDate(s.joinDate)?{classId:s.classId,level_id:s.level_id}:undefined);
      const level=placement&&(placement.classId===s.classId?(s.level_id??placement.level_id):placement.level_id);
      if(!placement||!inClass(placement.classId,level)||!inStatus(s.status)) return [];
      return [[s.code,s.fullName,className(placement.classId),levelName(placement.classId,level),s.joinDate,statusLabel(s.status)]];
    });
  } else if(f.kind==='membershipAttendance'||f.kind==='teacherAttendance') {
    headers=[r.date,r.name,r.class,r.level,r.status]; let attended=0;
    rows=db.attendanceSessions.filter(a=>inDate(a.date)&&attendanceSource(a)===(f.kind==='membershipAttendance'?'membership':'teacher')).flatMap(a=>a.records.flatMap(record=>{
      const s=student(record.studentId); if(!s)return [];
      const enrollment=s.enrollments.find(e=>e.academicYearId===a.academicYearId&&(a.classId.startsWith('membership:')||a.classId.startsWith('division:')||e.classId===a.classId));
      const classId=enrollment?.classId??s.classId; const level=enrollment?.level_id??s.level_id;
      if(!inClass(classId,level)||!inStatus(record.status))return [];
      if(record.status!=='absent') attended++;
      return [[a.date,s.fullName,className(classId),levelName(classId,level),statusLabel(record.status)]];
    }));
    summary=[{label:r.rate,value:rows.length?Math.round(attended/rows.length*1000)/10:0}];
  } else if(f.kind==='scores') {
    headers=[r.name,r.class,r.level,r.average,r.rank,r.quantity,r.date];
    const assessments=db.assessments.filter(a=>{
      const year=db.academicYears.find(y=>y.id===a.academicYearId);
      const start=normalizeReportDate(year?.startDate??''), end=normalizeReportDate(year?.endDate??'');
      return a.tenant_id===scope.tenantId&&student(a.studentId)&&inClass(a.classId,a.level_id??student(a.studentId)?.level_id)&&inStatus(student(a.studentId)?.status??'')&&start!==null&&end!==null&&start<=w.to&&end>=w.from;
    });
    rows=db.classes.flatMap(c=>db.academicYears.flatMap(y=>rankClass(assessments,c.id,y.id,f.levelId||undefined).map(a=>[student(a.studentId)?.fullName??'',c.name,levelName(c.id,student(a.studentId)?.level_id),a.average,a.rank,a.subjects,y.name])));
    summary=[{label:r.average,value:rows.length?Math.round(rows.reduce((n,row)=>n+Number(row[3]),0)/rows.length*10)/10:0}];
  } else if(f.kind==='transactions') {
    headers=[r.code,r.date,r.name,r.categoryLabel,r.amount,r.status]; let income=0,expense=0;
    rows=db.transactions.filter(tx=>inDate(tx.date)&&inStatus(tx.status)).map(tx=>{
      if(countsTowardBalance(tx)){const original=tx.originalTransactionId?db.transactions.find(o=>o.id===tx.originalTransactionId):tx; if(original?.type==='Income')income+=tx.effect*tx.amount; if(original?.type==='Expense')expense-=tx.effect*tx.amount;}
      return [tx.ref,tx.date,tx.description,t.finance.types[tx.type],tx.effect*tx.amount,statusLabel(tx.status)];
    }); summary=[{label:r.income,value:income},{label:r.expense,value:expense},{label:r.net,value:income-expense}];
  } else if(f.kind==='inventory') {
    headers=[r.code,r.name,r.date,r.quantity,r.available,r.status];
    rows=db.assets.filter(a=>inDate(a.acquiredDate)&&inStatus(a.condition)).map(a=>[a.code,a.name,a.acquiredDate,a.totalQuantity,availableQuantity(a,db.assetIssues),statusLabel(a.condition)]);
    summary=[{label:r.quantity,value:rows.reduce((n,row)=>n+Number(row[3]),0)}];
  } else if(f.kind==='issues') {
    headers=[r.name,r.date,r.body,r.quantity,r.status]; rows=db.assetIssues.filter(a=>inDate(a.issueDate)&&inStatus(a.status)).map(a=>[db.assets.find(x=>x.id===a.assetId)?.name??'',a.issueDate,a.recipientName,a.quantity,statusLabel(a.status)]);
  } else if(f.kind==='maintenance') {
    headers=[r.name,r.date,r.body,r.amount,r.status]; rows=db.assetMaintenance.filter(a=>inDate(a.date)&&inStatus(a.status)).map(a=>[db.assets.find(x=>x.id===a.assetId)?.name??'',a.date,a.description,a.cost,a.status==='completed'?t.assets.completed:t.assets.inProgress]);
  } else if(f.kind==='projects') {
    headers=[r.name,r.date,r.budget,r.spent,r.progress,r.status]; let totalBudget=0,totalSpent=0;
    rows=db.devProjects.filter(p=>own(p.tenant_id)&&inDate(p.startDate)&&inStatus(p.status)).map(p=>{
      totalBudget+=p.budget; totalSpent+=p.spent;
      return [p.title,normalizeReportDate(p.startDate)??p.startDate,p.budget,p.spent,`${p.progress}%`,statusLabel(p.status)];
    });
    summary=[{label:r.budget,value:totalBudget},{label:r.spent,value:totalSpent}];
  } else if(f.kind==='progressReports') {
    headers=[r.name,r.date,r.progress,r.body,r.author];
    rows=db.progressReports.filter(pr=>own(pr.tenant_id)&&inDate(pr.date)).flatMap(pr=>{
      const project=db.devProjects.find(p=>p.id===pr.projectId&&own(p.tenant_id));
      if(!project||!inStatus(project.status))return [];
      return [[project.title,normalizeReportDate(pr.date)??pr.date,`${pr.progress}%`,pr.note,pr.author]];
    });
  } else if(['mezmur','arts','communication','secretary'].includes(f.department)) {
    headers=[r.name,r.date,r.categoryLabel,r.status,r.body,r.confidential];
    const recordDate=(a:DbData['phase3Records'][number])=>a.kind==='card'?a.issueDate||a.date||a.createdAt:a.date||a.issueDate||a.createdAt;
    rows=db.phase3Records.filter(a=>a.tenant_id===scope.tenantId&&moduleKinds[f.department as keyof typeof moduleKinds].includes(a.kind)&&a.kind===f.kind&&inDate(recordDate(a))&&inStatus(a.status)&&(!f.classId||(a.kind==='card'?inClass(student(a.memberId)?.classId??'',student(a.memberId)?.level_id):a.targetType==='class'&&a.targetIds.includes(f.classId)))&&(!f.levelId||(a.kind==='card'&&student(a.memberId)?.level_id===f.levelId))).map(a=>[a.title,normalizeReportDate(recordDate(a))??'',a.category,statusLabel(a.status),a.body,a.confidential?r.yes:r.no]);
  }
  const basis=f.kind==='students'?r.bases.students:f.kind==='scores'?r.bases.scores:f.kind==='inventory'?r.bases.inventory:r.bases.other;
  return {title:`${r.departments[f.department]} — ${r.kinds[f.kind]}`,school:db.settings.schoolName,period:w.label,from:w.from,to:w.to,generated,filters:`${r.class}: ${f.classId?className(f.classId):r.all} · ${r.level}: ${levelName(f.classId,f.levelId)} · ${r.status}: ${f.status?statusLabel(f.status):r.all}`,dateBasis:basis,headers,rows,summary:[{label:r.count,value:rows.length},...summary]};
}