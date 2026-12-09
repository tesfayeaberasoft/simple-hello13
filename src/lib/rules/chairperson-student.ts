import type { User, Student, AcademicYear } from '@/types/models';
import { inTenant, type LoginTenant } from './login';

export const isChairperson = (user: User | undefined) => user?.role === 'manager' || user?.role === 'school_manager';

/** Idempotent, non-destructive identity link; never infer identity from a person's name. */
export function ensureChairpersonStudent(data: { users: User[]; students: Student[]; academicYears: AcademicYear[] }, tenant: LoginTenant): void {
  for (const account of data.users) {
    if (!isChairperson(account) || account.tenantId !== tenant.id || !inTenant(account, tenant)) continue;
    const id = account.studentId ?? `chairperson-student-${account.id}`;
    let student = data.students.find(row => row.id === id && inTenant(row, tenant));
    if (!student) {
      // A claimed foreign identity is not a license to create or relink that identity.
      if (data.students.some(row => row.id === id)) continue;
      student = { id, personId: id, code: `CP-${account.id}`, username: account.username,
        tenantId: tenant.id, schoolSlug: tenant.slug, fullName: account.fullName,
        christianName: '', gender: 'M', birthDate: '', phone: account.phone, address: '',
        guardianName: '', guardianPhone: '', guardianRelation: '', photoConsent: false,
        classId: '', status: 'active', joinDate: account.createdAt.slice(0, 10), notes: '', enrollments: [] };
      data.students.push(student);
    }
    account.studentId = student.id;
    account.schoolSlug ??= tenant.slug;
  }
}

export function chairpersonStudentActor(user: User | undefined, students: readonly Student[], tenant: LoginTenant, sessionSlug: string | null): User | undefined {
  if (!user?.active || !isChairperson(user) || sessionSlug !== tenant.slug || user.tenantId !== tenant.id || !inTenant(user, tenant)) return undefined;
  const student = students.find(row => row.id === user.studentId && inTenant(row, tenant) && row.status === 'active');
  if (!student) return undefined;
  return { ...user, fullName: student.fullName, role: 'student', classIds: student.classId ? [student.classId] : [] };
}
