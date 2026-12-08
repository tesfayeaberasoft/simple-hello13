import type { Role } from "@/types/models";
import { academicYearOf } from "./historicalRules";
import { documentYearLocked, datePeriodLocked, isPeriodLocked, periodMutationError, yearDefinitionError } from "./part3Rules";
import type { HistoricalContext, HistoricalFilterState, HistoricalDataset } from "../types/historicalData";
import type { ArchiveDocument, AssetHistoryRecord, AttendanceHistoryRecord, FinanceHistoryRecord, HistoryMutation, HistoryWriteContext } from "../types/part2";

export const financeHistoryAllowed = (role: Role | undefined) => !!role && ["manager", "school_manager", "finance", "finance_head"].includes(role);
export const financeCorrectionAllowed = (role: Role | undefined) => role === "finance" || role === "finance_head";
export const ownsHistory = (row: { tenantId: string; schoolSlug: string }, ctx: HistoricalContext) => !!ctx.tenantId && !!ctx.schoolSlug && row.tenantId === ctx.tenantId && row.schoolSlug === ctx.schoolSlug;
export function archiveVisible(row: ArchiveDocument, ctx: HistoricalContext) {
  if (!ownsHistory(row, ctx) || !ctx.role) return false;
  if (ctx.role === "student") return !!ctx.ownDepartments?.includes(row.department);
  if (["teacher", "system_admin", "department_member"].includes(ctx.role)) return false;
  if (row.department === "finance") return financeHistoryAllowed(ctx.role);
  if (["manager", "school_manager", "secretary"].includes(ctx.role)) return true;
  const own: Partial<Record<Role, string>> = { membership_head: "membership", education_head: "education", communication_head: "communication", finance: "finance", finance_head: "finance", asset: "assets", asset_head: "assets", mezmur: "mezmur", mezmur_head: "mezmur", arts_head: "arts", development: "development", development_head: "development" };
  return own[ctx.role] === row.department;
}
export function canManageArchive(row: ArchiveDocument, ctx: HistoricalContext) {
  return archiveVisible(row, ctx) && (row.department === "finance" ? financeCorrectionAllowed(ctx.role) : ["manager", "school_manager", "secretary"].includes(ctx.role ?? ""));
}
const range = (date: string, f: HistoricalFilterState) => (!f.from || date >= f.from) && (!f.to || date <= f.to);
const search = (f: HistoricalFilterState, ...values: string[]) => !f.query?.trim() || values.some(v => v.toLocaleLowerCase().includes(f.query?.trim().toLocaleLowerCase() ?? ""));
export function filterFinance(rows: FinanceHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter(r => (!f.financialYear || r.financialYear === f.financialYear) && (!f.status || r.status === f.status) && (!f.category || r.category === f.category) && range(r.date, f) && search(f, r.reference, r.description, r.category));
}
export function financeTotals(rows: FinanceHistoryRecord[]) {
  const income = rows.filter(r => r.status === "posted" && r.type === "income").reduce((s,r) => s+r.amount,0);
  const expense = rows.filter(r => r.status === "posted" && r.type === "expense").reduce((s,r) => s+r.amount,0);
  return { income, expense, balance: income-expense };
}
export function financePeriods(rows: FinanceHistoryRecord[], mode: "annual" | "quarterly" | "monthly") {
  const groups = new Map<string, FinanceHistoryRecord[]>();
  for (const r of rows) {
    const key = mode === "annual" ? String(r.financialYear) : mode === "monthly" ? r.date.slice(0,7) : `${r.date.slice(0,4)} / ${Math.ceil(Number(r.date.slice(5,7))/3)}`;
    groups.set(key, [...(groups.get(key) ?? []),r]);
  }
  return [...groups].sort(([a],[b]) => a.localeCompare(b)).map(([period, records]) => ({ period, date: records[0]?.date ?? "", year: records[0]?.financialYear ?? 0, ...financeTotals(records) }));
}
export function filterAttendance(rows: AttendanceHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter(r => (!f.academicYear || r.academicYear === f.academicYear) && (!f.division || r.division === f.division) && (!f.level || r.level === f.level) && (!f.className || r.className === f.className) && (!f.department || r.department === f.department) && (!f.personType || r.personType === f.personType) && (!f.member || r.personId === f.member) && (!f.status || r.status === f.status) && range(r.date,f) && search(f,r.personName,r.personId));
}
export function attendanceStats(rows: AttendanceHistoryRecord[]) {
  const people = new Map<string, { name: string; absent: number; total: number; inactive: boolean }>();
  for (const r of rows) { const p = people.get(`${r.personType}:${r.personId}`) ?? { name:r.personName, absent:0,total:0,inactive:false }; p.total++; if(r.status === "absent") p.absent++; p.inactive ||= r.memberStatus === "inactive"; people.set(`${r.personType}:${r.personId}`,p); }
  const present = rows.filter(r => r.status === "present" || r.status === "late").length;
  return { total: rows.length, present, absent: rows.filter(r=>r.status === "absent").length, rate: rows.length ? Math.round(present/rows.length*100):0,
    people: [...people.values()].sort((a,b)=>b.absent-a.absent), inactive: [...people.values()].filter(p=>p.inactive).length,
    trends: [...new Set(rows.map(r=>r.date.slice(0,7)))].sort().map(month=>{const group=rows.filter(r=>r.date.startsWith(month));return {month,date:group[0]?.date??"",rate:Math.round(group.filter(r=>r.status==="present"||r.status==="late").length/group.length*100)};}) };
}
export function filterAssets(rows: AssetHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter(r => (!f.academicYear || academicYearOf(r.date) === f.academicYear) && (!f.department || r.department === f.department) && (!f.category || r.category === f.category) && (!f.status || r.event === f.status) && range(r.date,f) && search(f,r.assetName,r.assetId,r.holder,r.reference));
}
export function filterDocuments(rows: ArchiveDocument[], f: HistoricalFilterState) {
  return rows.filter(r => (!f.academicYear || academicYearOf(r.date) === f.academicYear) && (!f.department || r.department === f.department) && (!f.documentType || r.type === f.documentType) && (!f.status || r.status === f.status) && range(r.date,f) && search(f,r.title));
}
/** No mutation can replace/delete a posted row. Corrections are pending requests, never balance effects. */
export function historyMutationError(m: HistoryMutation, data: HistoricalDataset, ctx: HistoryWriteContext): "denied" | "invalid" | "conflict" | "locked" | "checks" | "reason" | null {
  if (!ctx.userId || !ownsHistory(m.record,ctx)) return "denied";
  if (m.kind === "year") return yearDefinitionError(m.record, data, ctx);
  if (m.kind === "period") return periodMutationError(m.record, m.expectedRevision, data, ctx);
  if (m.kind === "correction") {
    const r=m.record; const original=(data.finance??[]).find(x=>x.id===r.originalId && ownsHistory(x,ctx));
    if (!financeCorrectionAllowed(ctx.role) || r.authorId!==ctx.userId) return "denied";
    if (!original || original.status!=="posted" || r.status!=="pending" || !r.reason.trim() || !Number.isFinite(r.amount) || r.amount<=0 || ![1,-1].includes(r.effect) || !["reversal","adjustment"].includes(r.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return "invalid";
    if (r.kind === "reversal" && (r.amount!==original.amount || r.effect!==(original.type==="income"?-1:1))) return "invalid";
    if ((data.corrections??[]).some(x=>x.originalId===r.originalId && x.id!==r.id)) return "conflict";
    if (isPeriodLocked(data,ctx,"financial",original.financialYear)) return "locked";
    return null;
  }
  const r=m.record; const old=(data.documents??[]).find(x=>x.id===r.id && ownsHistory(x,ctx));
  if (!canManageArchive(r,ctx) || (old && !canManageArchive(old,ctx))) return "denied";
  const last=r.versions.at(-1);
  if (!r.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !["minutes","letter","report","other"].includes(r.type) || !["active","archived"].includes(r.status) || !last || !last.note.trim() || (!last.body.trim() && !last.fileKey)) return "invalid";
  if (old?.status === "archived") return "conflict";
  if (r.department === "finance" ? datePeriodLocked(data,ctx,"financial",r.date) : documentYearLocked(data,ctx,r.date)) return "locked";
  if (m.expectedVersion !== (old?.versions.length ?? 0)) return "conflict";
  if (!old) { if(r.versions.length!==1 || last.number!==1 || last.authorId!==ctx.userId || r.status!=="active") return "invalid"; }
  else {
    if(r.title!==old.title || r.type!==old.type || r.department!==old.department || r.confidential!==old.confidential || r.date!==old.date) return "invalid";
    if (r.status === "archived") { if(JSON.stringify(r.versions)!==JSON.stringify(old.versions) || r.archivedBy!==ctx.userId || !r.archivedAt) return "invalid"; }
    else if(r.versions.length!==old.versions.length+1 || last.number!==r.versions.length || last.authorId!==ctx.userId || JSON.stringify(r.versions.slice(0,-1))!==JSON.stringify(old.versions)) return "invalid";
  }
  for(const v of r.versions) if(v.fileKey && v.fileKey!==archiveFileKey(r.tenantId,r.schoolSlug,r.id,v.number)) return "invalid";
  return null;
}
export const archiveFileKey = (tenantId:string,slug:string,id:string,version:number) => `ssms-history-file:${encodeURIComponent(tenantId)}:${encodeURIComponent(slug)}:${encodeURIComponent(id)}:${version}`;
