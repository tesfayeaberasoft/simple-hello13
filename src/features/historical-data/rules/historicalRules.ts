/**
 * Pure Historical Data rules (RBAC, scoping, filtering, calendar labels) so the future
 * Laravel backend can mirror them. Calendar conversion always goes through the
 * Ethiopian calendar algorithm — never a fixed year offset.
 */
import { archiveVisible, financeHistoryAllowed, filterFinance, filterAttendance, filterAssets, filterDocuments } from "./part2Rules";
import type { Role } from "@/types/models";
import { academicYearDates, formatEthDate, formatGregDate, isoToEth } from "@/lib/ethiopian-calendar";
import type {
  CalendarType, DepartmentKey, EthYear, HistoricalAccess, HistoricalContext, HistoricalDataset,
  HistoricalFilterState, HistoryCategory, StudentHistoryRecord, EducationHistoryRecord,
  LeadershipHistoryRecord, DepartmentHistoryRecord,
} from "../types/historicalData";
import { canSeePeriod } from "./part3Rules";

export const ALL_CATEGORIES: HistoryCategory[] = ["students", "education", "leadership", "departments", "finance", "attendance", "assets", "documents"];
const SCHOOL_WIDE: Role[] = ["school_manager", "manager", "secretary"];
const HEAD_DEPARTMENT: Partial<Record<Role, DepartmentKey>> = {
  membership_head: "membership", education_head: "education", communication_head: "communication",
  finance_head: "finance", finance: "finance", asset_head: "assets", asset: "assets", mezmur_head: "mezmur",
  mezmur: "mezmur", arts_head: "arts", development_head: "development", development: "development",
};

function departmentHistoryCategories(dept: DepartmentKey): HistoryCategory[] {
  const categories: HistoryCategory[] = ["leadership", "departments"];
  if (dept === "membership") categories.unshift("students");
  if (dept === "education") categories.unshift("students", "education");
  if (dept === "finance") categories.push("finance");
  if (dept === "assets") categories.push("assets");
  categories.push("attendance", "documents");
  if (dept === "finance") categories.push("closing");
  return categories;
}

/** Students need separately validated active assignments; their saved role alone never grants history. */
export function historicalAccess(role: Role | undefined, ownDepartments: readonly DepartmentKey[] = []): HistoricalAccess {
  if (!role) return { categories: [], departments: [] };
  if (SCHOOL_WIDE.includes(role)) return { categories: [...ALL_CATEGORIES.filter(c => c !== "finance" || financeHistoryAllowed(role)), "closing", ...(role === "secretary" ? [] : ["audit" as const])], departments: null };
  const dept = HEAD_DEPARTMENT[role];
  if (dept) return { categories: departmentHistoryCategories(dept), departments: [dept] };
  if (role !== "student") return { categories: [], departments: [] };
  const departments = [...new Set(ownDepartments)].filter((item): item is DepartmentKey => item !== "custom");
  const categories = departments.flatMap(departmentHistoryCategories).filter((item, index, all) => all.indexOf(item) === index);
  return { categories, departments };
}

export const canViewHistory = (role: Role | undefined, ownDepartments: readonly DepartmentKey[] = []) => historicalAccess(role, ownDepartments).categories.length > 0;

/** Keeps only records of the active school and the departments the role may review. */
export function scopeDataset(data: HistoricalDataset, ctx: HistoricalContext): HistoricalDataset {
  const access = historicalAccess(ctx.role, ctx.ownDepartments);
  const own = <T extends { tenantId: string; schoolSlug: string }>(rows: T[]) =>
    rows.filter((r) => r.tenantId === ctx.tenantId && r.schoolSlug === ctx.schoolSlug);
  const dept = <T extends { department: DepartmentKey }>(rows: T[]) =>
    access.departments === null ? rows : rows.filter((r) => access.departments?.includes(r.department));
  const allow = (c: HistoryCategory) => access.categories.includes(c);
  const years = access.categories.length ? own(data.academicYears) : [];
  return {
    ...(data.financialYears ? { financialYears: allow("finance") ? own(data.financialYears) : [] } : {}),
    ...(data.finance ? { finance: allow("finance") ? own(data.finance) : [] } : {}),
    ...(data.corrections ? { corrections: allow("finance") ? own(data.corrections) : [] } : {}),
    ...(data.attendance ? { attendance: allow("attendance") ? dept(own(data.attendance)) : [] } : {}),
    ...(data.assets ? { assets: allow("assets") ? dept(own(data.assets)) : [] } : {}),
    ...(data.documents ? { documents: allow("documents") ? data.documents.filter(r => archiveVisible(r, ctx)) : [] } : {}),
    ...(data.periods ? { periods: own(data.periods).filter(p => canSeePeriod(p.kind, ctx.role)) } : {}),
    ...(data.audit ? { audit: allow("audit") ? own(data.audit) : [] } : {}),
    academicYears: years,
    students: allow("students") ? own(data.students) : [],
    education: allow("education") ? own(data.education) : [],
    leadership: allow("leadership") ? dept(own(data.leadership)) : [],
    departments: allow("departments") ? dept(own(data.departments)) : [],
    trends: access.departments === null ? own(data.trends) : [],
    counts: access.departments === null && data.countScope?.tenantId === ctx.tenantId && data.countScope.schoolSlug === ctx.schoolSlug
      ? data.counts : { financialReports: 0, archivedDocuments: 0 },
    ...(data.countScope?.tenantId === ctx.tenantId && data.countScope.schoolSlug === ctx.schoolSlug ? { countScope: data.countScope } : {}),
  };
}

/** Ethiopian academic year that contains a Gregorian ISO date (Meskerem 1 starts the year). */
export const academicYearOf = (iso: string): EthYear => isoToEth(iso).year;

export function yearLabel(year: EthYear, calendar: CalendarType): string {
  if (calendar === "ethiopian") return `${year} ዓ.ም`;
  const { startDate, endDate } = academicYearDates(year);
  return `${startDate.slice(0, 4)}/${endDate.slice(2, 4)} እ.ኤ.አ`;
}

export function formatHistoryDate(iso: string | null | undefined, calendar: CalendarType): string {
  if (!iso) return "—";
  return calendar === "ethiopian" ? formatEthDate(iso, { short: true }) : formatGregDate(iso);
}

const inRange = (iso: string, f: HistoricalFilterState) => (!f.from || iso >= f.from) && (!f.to || iso <= f.to);
const matches = (q: string | undefined, ...values: string[]) => {
  const n = q?.trim().toLowerCase();
  return !n || values.some((v) => v.toLowerCase().includes(n));
};
/** A term [start, end] overlaps an academic year when it starts before the year ends and ends after it starts. */
function overlapsYear(start: string, end: string | null, year: EthYear) {
  const { startDate, calendarEndDate } = academicYearDates(year);
  return start <= calendarEndDate && (end ?? "9999-12-31") >= startDate;
}

export function filterStudents(rows: StudentHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter((s) => {
    const e = f.academicYear ? s.enrollments.filter((x) => x.academicYear === f.academicYear) : s.enrollments;
    if (f.academicYear && !e.length && (!s.registrationDate || academicYearOf(s.registrationDate) !== f.academicYear)) return false;
    if (f.division && !e.some((x) => x.division === f.division)) return false;
    if (f.level && !e.some((x) => x.level === f.level)) return false;
    if (f.className && !e.some((x) => x.className === f.className)) return false;
    if (f.status && s.status !== f.status) return false;
    return inRange(s.registrationDate, f) && matches(f.query ?? f.member, s.fullName, s.studentCode);
  });
}

export function filterEducation(rows: EducationHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter((c) => {
    const dates = academicYearDates(c.academicYear);
    const overlapsDates = (!f.from || dates.calendarEndDate >= f.from) && (!f.to || dates.startDate <= f.to);
    return (!f.academicYear || c.academicYear === f.academicYear) && (!f.division || c.division === f.division)
      && (!f.level || c.level === f.level) && (!f.className || c.className === f.className) && overlapsDates
      && matches(f.query, c.className, c.teacher, c.subject, c.topStudent);
  });
}

export function filterLeadership(rows: LeadershipHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter((l) => (!f.academicYear || overlapsYear(l.startDate, l.endDate, f.academicYear))
    && (!f.department || l.department === f.department)
    && (!f.status || (f.status === "current" ? l.endDate === null : l.endDate !== null))
    && (!f.from || (l.endDate ?? "9999-12-31") >= f.from) && (!f.to || l.startDate <= f.to)
    && matches(f.query ?? f.member, l.personName, l.position));
}

export function filterDepartments(rows: DepartmentHistoryRecord[], f: HistoricalFilterState) {
  return rows.filter((d) => (!f.academicYear || d.academicYear === f.academicYear) && (!f.department || d.department === f.department)
    && (!f.status || d.type === f.status) && inRange(d.date, f) && matches(f.query, d.title, d.summary));
}

/** Apply the same dashboard period/search controls to every available category. */
export function filterDataset(data: HistoricalDataset, f: HistoricalFilterState): HistoricalDataset {
  const yearVisible = (year: EthYear) => {
    const dates = academicYearDates(year);
    return (!f.academicYear || year === f.academicYear) && (!f.from || dates.calendarEndDate >= f.from) && (!f.to || dates.startDate <= f.to);
  };
  return {
    ...(data.financialYears ? { financialYears: data.financialYears.filter(r => !f.financialYear || r.year === f.financialYear) } : {}),
    ...(data.finance ? { finance: filterFinance(data.finance, f) } : {}),
    ...(data.corrections ? { corrections: data.corrections.filter(r => filterFinance(data.finance ?? [], f).some(o => o.id === r.originalId)) } : {}),
    ...(data.attendance ? { attendance: filterAttendance(data.attendance, f) } : {}),
    ...(data.assets ? { assets: filterAssets(data.assets, f) } : {}),
    ...(data.documents ? { documents: filterDocuments(data.documents, f) } : {}),
    academicYears: data.academicYears.filter((row) => yearVisible(row.year)),
    students: filterStudents(data.students, f),
    education: filterEducation(data.education, f),
    leadership: filterLeadership(data.leadership, f),
    departments: filterDepartments(data.departments, f),
    trends: data.trends.filter((row) => yearVisible(row.academicYear)),
    counts: data.counts,
    ...(data.countScope ? { countScope: data.countScope } : {}),
  };
}

export function historySummary(data: HistoricalDataset) {
  return {
    students: data.students.length,
    years: data.academicYears.length,
    financial: data.finance ? new Set(data.finance.filter(r => r.status === "posted").map(r => r.financialYear)).size : data.counts.financialReports,
    leadership: data.leadership.length,
    documents: data.documents ? data.documents.filter(r => r.status === "archived").length : data.counts.archivedDocuments,
    departments: data.departments.length,
  };
}
