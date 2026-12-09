import type { AuditLog, Role } from "@/types/models";
import { academicYearOf } from "./historicalRules";
import { academicYearDates } from "@/lib/ethiopian-calendar";
import type { HistoricalContext, HistoricalDataset } from "../types/historicalData";
import type { HistoryWriteContext } from "../types/part2";
import type { AuditEntity, AuditEntry, CloseCheck, PeriodAction, PeriodKind, PeriodRecord, PeriodStatus, YearDefinition } from "../types/part3";

const own = (r: { tenantId: string; schoolSlug: string }, ctx: HistoricalContext) => !!ctx.tenantId && !!ctx.schoolSlug && r.tenantId === ctx.tenantId && r.schoolSlug === ctx.schoolSlug;
const APPROVERS: Role[] = ["manager", "school_manager"];
const INITIATORS: Record<PeriodKind, Role[]> = { academic: ["manager", "school_manager", "secretary"], financial: ["manager", "school_manager", "finance", "finance_head"] };
export const MIN_REOPEN_REASON = 10;

export const periodId = (tenantId: string, slug: string, kind: PeriodKind, year: number) => `${tenantId}:${slug}:period:${kind}:${year}`;
export const canSeePeriod = (kind: PeriodKind, role: Role | undefined) => !!role && INITIATORS[kind].includes(role);
export const canInitiateClose = canSeePeriod;
export const canApprovePeriod = (role: Role | undefined) => !!role && APPROVERS.includes(role);
export const canCreateYear = (kind: PeriodKind, role: Role | undefined) => canSeePeriod(kind, role);
export const yearDefinitionId = (ctx: HistoricalContext, kind: PeriodKind, year: number) => `${ctx.tenantId}:${ctx.schoolSlug}:year:${kind}:${year}`;

export function yearDefinitionError(row: YearDefinition, data: HistoricalDataset, ctx: HistoryWriteContext): "denied" | "invalid" | "conflict" | null {
  if (!own(row, ctx) || !ctx.userId || !canCreateYear(row.kind, ctx.role)) return "denied";
  const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  if (!Number.isInteger(row.year) || row.year < 1900 || row.year > 2200 || row.id !== yearDefinitionId(ctx, row.kind, row.year) || !validDate(row.startDate) || !validDate(row.endDate) || row.startDate >= row.endDate) return "invalid";
  const years = row.kind === "academic" ? data.academicYears : data.financialYears ?? [];
  if (years.some(y => own(y, ctx) && (y.year === row.year || (y.startDate && y.endDate && row.startDate <= y.endDate && row.endDate >= y.startDate)))) return "conflict";
  return null;
}

/** Dates resolve inside each independently defined period, not an academic-year offset. */
export function periodYearForDate(data: HistoricalDataset, ctx: HistoricalContext, kind: PeriodKind, date: string): number {
  const years = kind === "academic" ? data.academicYears : data.financialYears ?? [];
  return years.find(y => {
    const fallback = academicYearDates(y.year);
    return own(y, ctx) && date >= (y.startDate ?? fallback.startDate) && date <= (y.endDate ?? fallback.calendarEndDate);
  })?.year ?? academicYearOf(date);
}
export const datePeriodLocked = (data: HistoricalDataset, ctx: HistoricalContext, kind: PeriodKind, date: string) => isPeriodLocked(data, ctx, kind, periodYearForDate(data, ctx, kind, date));

/** School-managed definitions alone authorize financial writes; never guess a year. */
export function managedFinancialYears(data: HistoricalDataset, ctx: HistoricalContext) {
  return (data.financialYears ?? []).filter(y => own(y, ctx) && (!y.isSample || (data.periods ?? []).some(p => own(p, ctx) && !p.isSample && p.kind === "financial" && p.year === y.year)));
}
export function financialEntryError(data: HistoricalDataset, ctx: HistoricalContext, date: string): "unopened" | "locked" | null {
  const year = managedFinancialYears(data, ctx).find(y => date >= y.startDate && date <= y.endDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || !year) return "unopened";
  return isPeriodLocked(data, ctx, "financial", year.year) ? "locked" : null;
}
export const CLOSED_NOTICE_MS = 28 * 24 * 60 * 60 * 1000;
export function periodClosedAt(period: PeriodRecord): string | undefined {
  if (period.status !== "closed") return undefined;
  const at = period.closedAt ?? [...period.events].reverse().find(e => e.action === "closed")?.at;
  return at && Number.isFinite(Date.parse(at)) ? at : undefined;
}
export function visibleFinancialPeriods(data: HistoricalDataset, ctx: HistoricalContext, now: number) {
  return managedFinancialYears(data, ctx).map(definition => ({ definition, period: periodFor(data, ctx, "financial", definition.year) }))
    .filter(({ period }) => {
      if (period.status !== "closed") return true;
      const at = periodClosedAt(period);
      return !!at && now < Date.parse(at) + CLOSED_NOTICE_MS;
    }).sort((a, b) => b.definition.year - a.definition.year);
}

export function periodReportSnapshot(data: HistoricalDataset, ctx: HistoricalContext, kind: PeriodKind, year: number): string {
  const records = kind === "academic" ? data.education.filter(r => own(r, ctx) && r.academicYear === year) : (data.finance ?? []).filter(r => own(r, ctx) && r.financialYear === year);
  return JSON.stringify([...records].sort((a, b) => a.id.localeCompare(b.id)));
}

/** The live state of a year; a year without a record is open. */
export function periodFor(data: HistoricalDataset, ctx: HistoricalContext, kind: PeriodKind, year: number): PeriodRecord {
  return (data.periods ?? []).find(p => own(p, ctx) && p.kind === kind && p.year === year)
    ?? { id: periodId(ctx.tenantId, ctx.schoolSlug, kind, year), tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false, kind, year, status: "open", revision: 0, events: [] };
}
/** Only an explicit closing locks a year; sample "closed" labels never block corrections. */
export const isPeriodLocked = (data: HistoricalDataset, ctx: HistoricalContext, kind: PeriodKind, year: number) =>
  (data.periods ?? []).some(p => own(p, ctx) && p.kind === kind && p.year === year && p.status === "closed");

export function preCloseChecks(data: HistoricalDataset, ctx: HistoricalContext, kind: PeriodKind, year: number): CloseCheck[] {
  const checks: CloseCheck[] = [];
  if (kind === "financial") {
    const rows = (data.finance ?? []).filter(r => own(r, ctx) && r.financialYear === year);
    const ids = new Set(rows.map(r => r.id));
    checks.push({ key: "pendingFinance", count: rows.filter(r => r.status === "pending").length, blocking: true });
    checks.push({ key: "pendingCorrections", count: (data.corrections ?? []).filter(c => own(c, ctx) && ids.has(c.originalId) && c.status === "pending").length, blocking: true });
    checks.push({ key: "noFinance", count: rows.length ? 0 : 1, blocking: false });
  } else {
    const rows = data.education.filter(r => own(r, ctx) && r.academicYear === year);
    checks.push({ key: "incompleteAssessments", count: rows.filter(r => r.assessments.length === 0).length, blocking: true });
    checks.push({ key: "noEducation", count: rows.length ? 0 : 1, blocking: false });
  }
  return checks;
}
export const checksPass = (checks: CloseCheck[]) => checks.every(c => !c.blocking || c.count === 0);

const NEXT: Record<PeriodAction, { from: PeriodStatus[]; to: PeriodStatus }> = {
  initiated: { from: ["open", "reopened"], to: "closing" },
  reviewed: { from: ["closing"], to: "reviewed" },
  closed: { from: ["reviewed"], to: "closed" },
  reopened: { from: ["closed"], to: "reopened" },
};

/** Builds the next record; the caller still submits it through the validated pipeline. */
export function advancePeriod(current: PeriodRecord, action: PeriodAction, actorId: string, at: string, reason = "", policyApproved = false, reportSnapshot?: string): PeriodRecord {
  const { closedAt: _closedAt, ...base } = current;
  return { ...base, ...(action === "closed" ? { closedAt: at } : {}), ...(reportSnapshot !== undefined ? { reportSnapshot } : {}), status: NEXT[action].to, revision: current.revision + 1, events: [...current.events, { action, actorId, at, reason: reason.trim(), ...(action === "reopened" ? { policyApproved } : {}) }] };
}

export function periodMutationError(next: PeriodRecord, expectedRevision: number, data: HistoricalDataset, ctx: HistoryWriteContext): "denied" | "invalid" | "conflict" | "checks" | "reason" | null {
  if (!ctx.userId || !own(next, ctx) || !["academic", "financial"].includes(next.kind)) return "denied";
  const yearExists = next.kind === "academic" ? data.academicYears.some(y => own(y, ctx) && y.year === next.year) : (data.financialYears ?? []).some(y => own(y, ctx) && y.year === next.year);
  if (!yearExists || next.id !== periodId(ctx.tenantId, ctx.schoolSlug, next.kind, next.year)) return "invalid";
  const current = periodFor(data, ctx, next.kind, next.year);
  if (expectedRevision !== current.revision) return "conflict";
  const event = next.events.at(-1);
  if (!event || next.revision !== current.revision + 1 || next.events.length !== current.events.length + 1 || JSON.stringify(next.events.slice(0, -1)) !== JSON.stringify(current.events)) return "invalid";
  const rule = NEXT[event.action];
  if (!rule || !rule.from.includes(current.status) || next.status !== rule.to) return "conflict";
  if (event.actorId !== ctx.userId || !/^\d{4}-\d{2}-\d{2}T/.test(event.at) || !Number.isFinite(Date.parse(event.at))) return "invalid";
  if (event.action === "closed" ? next.closedAt !== event.at : next.closedAt !== undefined) return "invalid";
  if (event.action === "closed" || event.action === "reopened") { if (!canApprovePeriod(ctx.role)) return "denied"; }
  else if (!canInitiateClose(next.kind, ctx.role)) return "denied";
  if ((event.action === "closed" || event.action === "reviewed") && !checksPass(preCloseChecks(data, ctx, next.kind, next.year))) return "checks";
  if (event.action === "reviewed" && next.reportSnapshot !== periodReportSnapshot(data, ctx, next.kind, next.year)) return "invalid";
  if (event.action !== "reviewed" && next.reportSnapshot !== current.reportSnapshot) return "invalid";
  if (event.action === "closed" && current.reportSnapshot !== periodReportSnapshot(data, ctx, next.kind, next.year)) return "conflict";
  if (event.action === "reopened" && event.reason.trim().length < MIN_REOPEN_REASON) return "reason";
  if (event.action === "reopened" && event.policyApproved !== true) return "denied";
  return null;
}

export const documentYearLocked = (data: HistoricalDataset, ctx: HistoricalContext, date: string) => datePeriodLocked(data, ctx, "academic", date);

/** One chronological, tenant-owned audit trail from samples and validated history changes. */
export function buildAuditLog(data: HistoricalDataset, ctx: HistoricalContext): AuditEntry[] {
  const base = { tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false };
  const derived: AuditEntry[] = [
    ...(data.corrections ?? []).filter(c => own(c, ctx)).map(c => ({ ...base, id: `audit-${c.id}`, actorId: c.authorId, action: c.kind, entity: "finance" as const, recordId: c.originalId, at: c.date, details: c.reason })),
    ...(data.documents ?? []).filter(d => own(d, ctx)).flatMap(d => [
      ...d.versions.map(v => ({ ...base, isSample: d.isSample, id: `audit-${d.id}-v${v.number}`, actorId: v.authorId, action: v.number === 1 ? "created" : "versioned", entity: "document" as const, recordId: d.id, at: v.date, details: `${d.title} · ${v.note}` })),
      ...(d.archivedAt ? [{ ...base, isSample: d.isSample, id: `audit-${d.id}-archived`, actorId: d.archivedBy ?? "", action: "archived", entity: "document" as const, recordId: d.id, at: d.archivedAt, details: d.title }] : []),
    ]),
    ...(data.periods ?? []).filter(p => own(p, ctx)).flatMap(p => p.events.map((e, i) => ({ ...base, id: `audit-${p.id}-${i}`, actorId: e.actorId, action: e.action, entity: "period" as const, recordId: `${p.kind}:${p.year}`, at: e.at, details: e.reason }))),
  ];
  return [...(data.audit ?? []).filter(a => own(a, ctx)), ...derived].sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
}
export function filterAudit(rows: AuditEntry[], f: { entity?: string; actor?: string; from?: string; to?: string; query?: string }) {
  const q = f.query?.trim().toLocaleLowerCase();
  return rows.filter(r => (!f.entity || r.entity === f.entity) && (!f.actor || r.actorId === f.actor) && (!f.from || r.at.slice(0, 10) >= f.from) && (!f.to || r.at.slice(0, 10) <= f.to)
    && (!q || [r.details, r.recordId, r.actorId].some(v => v.toLocaleLowerCase().includes(q))));
}

const ENTITY_HINTS: [RegExp, AuditEntity][] = [
  [/ዓመት|ዘመን|መዝጊያ/, "period"], [/ሰነድ/, "document"], [/ንብረት/, "asset"], [/ፋይናንስ|ገቢ|ወጪ|ክፍያ|ማስተካከያ/, "finance"],
  [/መምህር/, "teacher"], [/አመራር|ኃላፊነት|ሹመት/, "leadership"], [/ተጠቃሚ|መለያ|ፈቃድ|ሚና|ቅንብር/, "permission"], [/ተማሪ|አባል|ምድብ/, "student"],
];
/** Classifies a school action-log row into the audit entity it touched. */
export function auditEntityOf(log: Pick<AuditLog, "module" | "entity">): AuditEntity {
  const text = `${log.entity} ${log.module}`;
  return ENTITY_HINTS.find(([re]) => re.test(text))?.[1] ?? "other";
}
/** The active school's own action log, stamped with its scope; callers pass only that school's dataset. */
export function storeAuditEntries(logs: AuditLog[], ctx: HistoricalContext): AuditEntry[] {
  if (!ctx.tenantId || !ctx.schoolSlug) return [];
  return logs.map(l => ({ id: `log-${l.id}`, tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false, actorId: l.userId, action: l.action, entity: auditEntityOf(l), recordId: l.entityId, at: l.createdAt, details: [l.module, l.details].filter(Boolean).join(" · ") }));
}
