import type { DbData } from "@/stores/db";
import { finalScore } from "@/lib/rules/education";
import { academicYearDates } from "@/lib/ethiopian-calendar";
import { academicYearOf } from "./historicalRules";
import type { HistoricalContext, HistoricalDataset, EducationHistoryRecord } from "../types/historicalData";
import type { FinanceHistoryRecord } from "../types/part2";

export type LiveHistorySource = Pick<DbData, "academicYears" | "classes" | "students" | "teachers" | "lessonSchedules" | "assessments" | "transactions" | "financeCategories"> & { tenantId: string | null; tenantSlug: string | null };

/** Only the active tenant's dataset can be projected; no global-store import or reseeding. */
export function withLiveHistory(raw: HistoricalDataset, ctx: HistoricalContext, source?: LiveHistorySource): HistoricalDataset {
  if (!source || source.tenantId !== ctx.tenantId || source.tenantSlug !== ctx.schoolSlug) return raw;
  const base = { tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false };
  const liveYears = source.academicYears.map(y => ({ ...base, id: y.id, year: academicYearOf(y.startDate), startDate: y.startDate, endDate: y.endDate, status: y.status === "closed" ? "closed" as const : "active" as const }));
  const years = [...raw.academicYears.filter(y => !liveYears.some(l => l.year === y.year)), ...liveYears];
  const education: EducationHistoryRecord[] = source.classes.flatMap(cls => {
    const year = liveYears.find(y => y.id === cls.academicYearId);
    if (!year) return [];
    const scores = source.assessments.filter(a => a.tenant_id === ctx.tenantId && a.classId === cls.id && a.academicYearId === cls.academicYearId);
    const roster = source.students.filter(s => s.tenantId === ctx.tenantId && (!s.schoolSlug || s.schoolSlug === ctx.schoolSlug) && s.enrollments.some(e => e.classId === cls.id && e.academicYearId === cls.academicYearId));
    const lessons = source.lessonSchedules.filter(l => l.tenant_id === ctx.tenantId && l.classId === cls.id && l.academicYearId === cls.academicYearId);
    const teachers = source.teachers.filter(t => t.tenant_id === ctx.tenantId && t.classIds.includes(cls.id));
    const subjects = [...new Set([...lessons.map(l => l.subject), ...scores.map(s => s.subject)])];
    const assessments = subjects.flatMap(subject => {
      const marks = scores.filter(s => s.subject === subject);
      // A partial roster must not look like a completed class assessment.
      if (!marks.length || roster.some(s => !marks.some(m => m.studentId === s.id))) return [];
      return [{ name: subject, date: year.endDate, average: marks.reduce((sum, s) => sum + finalScore(s), 0) / marks.length }];
    });
    return [{ ...base, id: `live-${cls.id}`, academicYear: year.year, division: "", level: cls.level, className: cls.name, teacher: teachers.map(t => t.fullName).join("፣ "), subject: subjects.join("፣ "), schedule: cls.schedule, lessonsCovered: 0, assessments, passRate: scores.length ? Math.round(scores.filter(s => finalScore(s) >= 50).length / scores.length * 100) : 0, topStudent: "", promotedCount: roster.filter(s => s.enrollments.some(e => e.academicYearId === cls.academicYearId && e.status === "promoted")).length, enrolledCount: roster.length, teacherChanges: [] }];
  });
  const financialYears = new Map((raw.financialYears ?? []).map(y => [y.year, y]));
  const finance: FinanceHistoryRecord[] = source.transactions.filter(tx => ["Income", "Expense"].includes(tx.type) && ["Pending", "Verified"].includes(tx.status)).map(tx => {
    const period = [...financialYears.values()].find(y => tx.date >= y.startDate && tx.date <= y.endDate);
    const year = period?.year ?? academicYearOf(tx.date);
    if (!financialYears.has(year)) { const dates = academicYearDates(year); financialYears.set(year, { ...base, id: `live-financial-${year}`, year, startDate: dates.startDate, endDate: dates.calendarEndDate, status: "active" }); }
    return { ...base, id: `live-${tx.id}`, financialYear: year, date: tx.date, type: tx.type === "Income" ? "income" : "expense", category: source.financeCategories.find(c => c.id === tx.categoryId)?.name ?? "—", amount: tx.amount, reference: tx.ref, description: tx.description, status: tx.status === "Pending" ? "pending" : "posted", approvedBy: tx.verifiedBy ?? "", approvedAt: tx.verifiedAt ?? "", supportingReference: tx.receiptNo ?? "" };
  });
  return { ...raw, academicYears: years, education: [...raw.education.filter(r => !education.some(l => l.academicYear === r.academicYear)), ...education], financialYears: [...financialYears.values()], finance: [...(raw.finance ?? []), ...finance] };
}