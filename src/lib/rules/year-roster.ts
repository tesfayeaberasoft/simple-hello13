import type { Student, AcademicYear } from '@/types/models';
import { inTenant, type LoginTenant } from './login';

/** Stable identity with the selected enrollment's class, never the latest class. */
export function studentInYear(student: Student, yearId: string, year?: AcademicYear): Student | undefined {
  const enrollment = (student.enrollments ?? []).find(e => e.academicYearId === yearId);
  if (!enrollment) {
    // Unassigned registrations belong to their registration year, never every year.
    if (year && !student.classId && !(student.enrollments ?? []).length && student.joinDate >= year.startDate && student.joinDate <= year.endDate) return student;
    return undefined;
  }
  const { division_id: _division, level_id: _level, ...identity } = student;
  return { ...identity, classId: enrollment.classId,
    ...(enrollment.division_id ? { division_id: enrollment.division_id } : {}),
    ...(enrollment.level_id ? { level_id: enrollment.level_id } : {}),
    status: enrollment.status === 'graduated' ? 'graduated' : student.status === 'graduated' ? 'active' : student.status };
}

export function studentsForAcademicYear(students: readonly Student[], yearId: string | undefined, tenant: LoginTenant | undefined): Student[] {
  if (!yearId || !tenant?.id || !tenant.slug) return [];
  return students.filter(st => inTenant(st, tenant)).flatMap(st => {
    const row = studentInYear(st, yearId);
    return row ? [row] : [];
  });
}
