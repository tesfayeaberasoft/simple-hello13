import type { DbData, Promotion } from '@/stores/db';
import type { AcademicYear, Student } from '@/types/models';
import { historicalRawData } from '@/features/historical-data/services/historicalDataService';
import { isPeriodLocked } from '@/features/historical-data/rules/part3Rules';
import { academicYearOf } from '@/features/historical-data/rules/historicalRules';
import { workspaceAssignments, permittedWorkspaceAssignments, DEPARTMENT_ROLES } from './department-workspace';
import { departmentKey } from './leadership-assignments';
export { studentInYear, studentsForAcademicYear } from './year-roster';
import { inTenant } from './login';
import { todayIso } from '@/lib/ethiopian-calendar';
import { t } from '@/i18n';

export function selectedStudentYear(years: readonly AcademicYear[], requested?: string): AcademicYear | undefined {
  return years.find(y => y.id === requested) ?? years.find(y => y.status === 'active') ?? years.find(y => y.status !== 'closed') ?? years[0];
}

export function studentYearLocked(source: DbData & { tenantId: string | null; tenantSlug: string | null }, yearId: string | undefined): boolean {
  const year = source.academicYears.find(y => y.id === yearId);
  if (!year) return true;
  if (year.status === 'closed') return true;
  if (!source.tenantId || !source.tenantSlug) return true;
  const ctx = { tenantId: source.tenantId, schoolSlug: source.tenantSlug, role: undefined };
  return isPeriodLocked(historicalRawData(ctx, source.historyMutations, source), ctx, 'academic', academicYearOf(year.startDate));
}

/** Planned or closed years are never the current dashboard population. */
export function activeStudentYear(source: DbData & { tenantId: string | null; tenantSlug: string | null }): AcademicYear | undefined {
  return source.academicYears.find(year => year.status === 'active' && !studentYearLocked(source, year.id));
}

/** Appointments span years until explicitly ended; promotion must not clone/revive them. */
export function studentResponsibilities(source: DbData & { tenantId: string | null; tenantSlug: string | null }, student: Student, year: AcademicYear): string[] {
  if (!source.tenantId || !source.tenantSlug || !inTenant(student, { id: source.tenantId, slug: source.tenantSlug }) || !student.enrollments.some(e => e.academicYearId === year.id)) return [];
  const asOf = todayIso() < year.endDate ? todayIso() : year.endDate;
  const holders = workspaceAssignments(source.leadershipAssignments, source.leadershipPositions, source.roleHolders).filter(h => !h.endDate);
  const leadership = permittedWorkspaceAssignments(holders, student.id, source.tenantId, asOf, source.leadershipPolicies)
    .flatMap(h => {
      const department = source.departments.find(d => d.id === h.departmentId && d.tenant_id === source.tenantId && d.active !== false);
      if (!department) return [];
      const key = departmentKey(department);
      return [key ? t.roles[DEPARTMENT_ROLES[key]] : `${department.name} · ${h.roleTitle.replace(/(ኃላፊ)(?:\s+ኃላፊ)+/g, '$1')}`];
    });
  const teaching = source.teachers.some(row => row.tenant_id === source.tenantId && row.studentId === student.id && row.status === 'active' && row.joinDate <= year.endDate);
  return [...new Set([...leadership, ...(teaching ? [t.roles.teacher] : [])].filter(Boolean))];
}

export function studentPromotionError(source: DbData & { tenantId: string | null; tenantSlug: string | null }, fromYearId: string | undefined, toYearId: string, promotions: readonly Promotion[]): string | null {
  const from = source.academicYears.find(y => y.id === fromYearId);
  const to = source.academicYears.find(y => y.id === toYearId);
  if (studentYearLocked(source, from?.id) || studentYearLocked(source, to?.id)) return t.history.errors.locked;
  if (!from || !to || to.startDate <= from.endDate || !promotions.length || new Set(promotions.map(p => p.studentId)).size !== promotions.length) return t.students.invalid;
  for (const p of promotions) {
    const student = source.students.find(st => st.id === p.studentId && st.tenantId === source.tenantId && (!st.schoolSlug || st.schoolSlug === source.tenantSlug));
    if (!student || student.status !== 'active' || !student.enrollments.some(e => e.academicYearId === from.id) || !['promoted', 'repeated', 'graduated'].includes(p.status)) return t.students.invalid;
    if (student.enrollments.some(e => e.academicYearId === toYearId)) return t.students.alreadyEnrolled;
    if (p.status !== 'graduated' && !source.classes.some(c => c.id === p.toClassId && c.academicYearId === toYearId)) return t.students.invalid;
  }
  return null;
}