import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { seedData, useDb } from '@/stores/db';
import { useAuth } from '@/stores/auth';
import { academicYearDates } from '@/lib/ethiopian-calendar';
import { selectedStudentYear, studentInYear, studentPromotionError, studentResponsibilities, studentYearLocked } from '@/lib/rules/student-years';
import { activeStudentYear, studentsForAcademicYear } from '@/lib/rules/student-years';
import { attendanceRoster } from '@/lib/rules/attendance';
import { membershipKpis } from '@/lib/rules/membership';
import { StudentProfile } from '@/components/students/StudentProfile';
import { formatETB } from '@/lib/format';
import { MembershipPage } from '@/components/membership/MembershipPage';
import { t } from '@/i18n';

const router = vi.hoisted(() => ({ search: { tab: 'members' } as Record<string, unknown>, navigate: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ schoolSlug: "baja" }), useNavigate: () => router.navigate, useRouterState: () => router.search }));
vi.mock('@/components/dept/DeptUi', () => ({ BackToDashboard: () => null, OverviewCard: () => null, QuickActions: () => null, SectionLinks: () => null }));
vi.mock('@/components/reports/DepartmentReportAction', () => ({ DepartmentReportAction: () => null }));

function fixture() {
  const source = { ...seedData(), tenantId: 'school-baja', tenantSlug: 'baja' };
  source.historyMutations = [];
  source.academicYears = [2018, 2019, 2020].map((year) => ({ id: `ay-${year}`, name: `${year} ዓ.ም`, ...academicYearDates(year), status: year === 2018 ? 'closed' as const : year === 2019 ? 'active' as const : 'planned' as const }));
  source.classes = source.academicYears.map(year => ({ id: `class-${year.id}`, academicYearId: year.id, name: year.name, level: '', teacherIds: [], room: '', schedule: '', color: 'brand' }));
  source.students = [{ ...source.students[0]!, id: 'pupil', fullName: 'የሙከራ ተማሪ', tenantId: source.tenantId, schoolSlug: source.tenantSlug, status: 'active', classId: 'class-ay-2019', enrollments: [
    { academicYearId: 'ay-2018', classId: 'class-ay-2018', status: 'enrolled' },
    { academicYearId: 'ay-2019', classId: 'class-ay-2019', status: 'enrolled' },
  ] }];
  source.departments = [{ id: 'membership', standardKey: 'membership', tenant_id: source.tenantId, name: 'አባላት', description: '', leaderName: '', color: '', icon: '', active: true }];
  source.leadershipAssignments = []; source.leadershipPositions = []; source.leadershipPolicies = []; source.teachers = [];
  source.roleHolders = [{ id: 'head', studentId: 'pupil', departmentId: 'membership', tenant_id: source.tenantId, roleTitle: 'የአባላት ኃላፊ', status: 'active', since: source.academicYears[0]!.startDate, meetingsHeld: 0, meetingsAttended: 0 }];
  source.membershipEnrollments = [];
  source.users = [{ ...source.users[0]!, id: 'membership-user', role: 'membership_head', active: true, tenantId: source.tenantId, schoolSlug: source.tenantSlug }];
  return source;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
  useDb.setState(fixture()); useAuth.getState().setSession('membership-user', 'test-session', 'baja');
  router.search = { tab: 'members' }; router.navigate.mockReset();
});
afterEach(() => { cleanup(); useAuth.getState().clear(); vi.useRealTimers(); });
const promotion = [{ studentId: 'pupil', toClassId: 'class-ay-2020', status: 'promoted' as const }];

describe('student academic years and non-destructive progression', () => {
  it('defaults to active, then open, and honors an explicit closed year', () => {
    const years = fixture().academicYears;
    expect(selectedStudentYear(years)?.id).toBe('ay-2019');
    expect(selectedStudentYear(years, 'ay-2018')?.id).toBe('ay-2018');
    expect(selectedStudentYear(years, 'missing')?.id).toBe('ay-2019');
    expect(selectedStudentYear(years.filter(y => y.status !== 'active'))?.id).toBe('ay-2020');
    expect(selectedStudentYear([])).toBeUndefined();
  });
  it('reads historical classes from enrollment, not the latest class', () => {
    const pupil = fixture().students[0]!;
    expect(studentInYear(pupil, 'ay-2018')?.classId).toBe('class-ay-2018');
    expect(studentInYear(pupil, 'ay-2020')).toBeUndefined();
  });
  it('preserves source enrollment and responsibility while mirroring destination membership', () => {
    const before = useDb.getState(); const original = structuredClone(before.students[0]!.enrollments); const holders = structuredClone(before.roleHolders);
    expect(before.promoteStudents('ay-2020', promotion, 'ay-2019')).toMatchObject({ ok: true, value: 1 });
    const after = useDb.getState();
    expect(after.students[0]!.enrollments.slice(0, 2)).toEqual(original);
    expect(studentInYear(after.students[0]!, 'ay-2019')?.classId).toBe('class-ay-2019');
    expect(after.students[0]!.enrollments[2]).toMatchObject({ academicYearId: 'ay-2020', fromAcademicYearId: 'ay-2019', progression: 'promoted' });
    expect(after.membershipEnrollments).toHaveLength(1);
    expect(after.membershipEnrollments[0]).toMatchObject({ tenant_id: after.tenantId, studentId: 'pupil', academicYearId: 'ay-2020' });
    expect(after.roleHolders).toEqual(holders);
    expect(studentResponsibilities(after, after.students[0]!, after.academicYears[2]!)).toEqual([t.roles.membership_head]);
    expect(after.promoteStudents('ay-2020', promotion, 'ay-2019')).toMatchObject({ ok: false, error: t.students.alreadyEnrolled });
    expect(useDb.getState().membershipEnrollments).toHaveLength(1);
  });
  it('does not revive ended leadership or inactive teaching', () => {
    const source = fixture(); source.roleHolders[0] = { ...source.roleHolders[0]!, status: 'completed', endDate: '2026-10-01' };
    expect(studentResponsibilities(source, source.students[0]!, source.academicYears[1]!)).toEqual([]);
  });
  it('rejects foreign student tenants and mismatched school slugs before mutation', () => {
    for (const patch of [{ tenantId: 'other' }, { schoolSlug: 'other' }]) {
      const source = fixture(); source.students[0] = { ...source.students[0]!, ...patch }; useDb.setState(source);
      expect(studentPromotionError(source, 'ay-2019', 'ay-2020', promotion)).toBe(t.students.invalid);
      expect(useDb.getState().promoteStudents('ay-2020', promotion, 'ay-2019').ok).toBe(false);
      expect(useDb.getState().students[0]!.enrollments).toHaveLength(2);
      expect(studentResponsibilities(source, source.students[0]!, source.academicYears[1]!)).toEqual([]);
    }
  });
  it('blocks closed source/destination promotion and closed-class imports until reopened', () => {
    const source = fixture(); source.academicYears[1]!.status = 'closed'; useDb.setState(source);
    expect(studentYearLocked(source, 'ay-2019')).toBe(true);
    expect(useDb.getState().promoteStudents('ay-2020', promotion, 'ay-2019')).toMatchObject({ ok: false, error: t.history.errors.locked });
    expect(useDb.getState().importStudents([{ ...source.students[0]!, classId: 'class-ay-2019' }])).toMatchObject({ ok: false, error: t.history.errors.locked });
    source.academicYears[1]!.status = 'active'; source.academicYears[2]!.status = 'closed'; useDb.setState(source);
    expect(useDb.getState().promoteStudents('ay-2020', promotion, 'ay-2019').ok).toBe(false);
    source.academicYears[2]!.status = 'planned'; useDb.setState(source);
    expect(useDb.getState().promoteStudents('ay-2020', promotion, 'ay-2019').ok).toBe(true);
  });
  it('rejects duplicate batches and classes outside the destination year', () => {
    const source = fixture();
    expect(studentPromotionError(source, 'ay-2019', 'ay-2020', [...promotion, ...promotion])).toBe(t.students.invalid);
    expect(studentPromotionError(source, 'ay-2019', 'ay-2020', [{ ...promotion[0]!, toClassId: 'class-ay-2019' }])).toBe(t.students.invalid);
  });
});

describe('Membership head student tools', () => {
  it('renders the shared year selector, responsibilities and opens import and promotion in place', () => {
    render(<MembershipPage />);
    expect(screen.getByRole('combobox', { name: t.students.year })).toHaveValue('ay-2019');
    expect(screen.getByRole('combobox', { name: t.students.year }).querySelectorAll('option')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: t.students.import }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName(t.students.import);
    expect(screen.getByRole('dialog').querySelector('input[type=file]')).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: t.actions.cancel }));
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'የሙከራ ተማሪ' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: t.students.promote }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName(t.students.promote);
  });
  it('locks closed-year tools and changes year without losing department URL scope', () => {
    router.search = { d: 'membership', tab: 'members', academicYear: 'ay-2018' };
    render(<MembershipPage />);
    expect(screen.getByRole('button', { name: t.students.import })).toBeDisabled();
    expect(screen.getByRole('button', { name: t.students.promote })).toBeDisabled();
    expect(screen.getByText(t.students.closedYear)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: t.students.year }), { target: { value: 'ay-2019' } });
    expect(router.navigate).toHaveBeenCalledWith({ to: '.', search: { d: 'membership', tab: 'members', academicYear: 'ay-2019' }, replace: true });
  });
});


describe('year-isolated attendance and dashboard populations', () => {
  function population() {
    const source = fixture();
    const pupil = source.students[0];
    if (!pupil) throw new Error('Missing fixture student');
    source.students = [
      { ...pupil, classId: 'class-ay-2020', enrollments: [...pupil.enrollments, { academicYearId: 'ay-2020', classId: 'class-ay-2020', status: 'promoted' }] },
      { ...pupil, id: 'future', enrollments: [{ academicYearId: 'ay-2020', classId: 'class-ay-2020', status: 'enrolled' }] },
      { ...pupil, id: 'foreign', tenantId: 'foreign' },
      { ...pupil, id: 'foreign-slug', schoolSlug: 'foreign' },
    ];
    return source;
  }
  it('membership all-members excludes 2020-only and foreign enrollments from 2019', () => {
    const source = population();
    expect(attendanceRoster(source.students, source.classes, 'membership:all', 'ay-2019', 'membership', { id: source.tenantId, slug: source.tenantSlug }).map(st => st.id)).toEqual(['pupil']);
    expect(attendanceRoster(source.students, source.classes, 'membership:all', 'ay-2020', 'membership', { id: source.tenantId, slug: source.tenantSlug }).map(st => st.id)).toEqual(['pupil', 'future']);
  });
  it('teachers and membership class rosters use the enrollment class after promotion', () => {
    const source = population();
    for (const stream of ['teacher', 'membership'] as const) {
      const rows = attendanceRoster(source.students, source.classes, 'class-ay-2019', 'ay-2019', stream, { id: source.tenantId, slug: source.tenantSlug });
      expect(rows.map(st => [st.id, st.classId])).toEqual([['pupil', 'class-ay-2019']]);
      expect(attendanceRoster(source.students, source.classes, 'class-ay-2020', 'ay-2019', stream)).toEqual([]);
    }
  });
  it('chairperson and membership counts use only the active open year and change when it switches', () => {
    const source = population();
    const current = studentsForAcademicYear(source.students, activeStudentYear(source)?.id, { id: source.tenantId, slug: source.tenantSlug });
    expect(current.filter(st => st.status === 'active')).toHaveLength(1);
    expect(membershipKpis(current, [], []).total).toBe(1);
    source.academicYears = source.academicYears.map(y => ({ ...y, status: y.id === 'ay-2020' ? 'active' : 'closed' }));
    const next = studentsForAcademicYear(source.students, activeStudentYear(source)?.id, { id: source.tenantId, slug: source.tenantSlug });
    expect(next.filter(st => st.status === 'active')).toHaveLength(2);
    expect(membershipKpis(next, [], []).total).toBe(2);
    source.academicYears = source.academicYears.map(y => ({ ...y, status: 'closed' }));
    expect(activeStudentYear(source)).toBeUndefined();
    expect(studentsForAcademicYear(source.students, activeStudentYear(source)?.id, { id: source.tenantId, slug: source.tenantSlug })).toEqual([]);
  });
  it('formats duplicate generic head assignments using each specific department', () => {
    const source = fixture(), pupil = source.students[0], year = source.academicYears[1], holder = source.roleHolders[0];
    if (!pupil || !year || !holder) throw new Error('Incomplete fixture');
    source.departments = ['membership', 'finance', 'assets', 'education'].map(key => ({ id: key, standardKey: key as 'membership' | 'finance' | 'assets' | 'education', tenant_id: source.tenantId, name: key, description: '', leaderName: '', color: '', icon: '', active: true }));
    source.roleHolders = source.departments.flatMap(d => [0, 1].map(n => ({ ...holder, id: `${d.id}-${n}`, departmentId: d.id, roleTitle: 'ኃላፊ ኃላፊ' })));
    expect(studentResponsibilities(source, pupil, year).sort()).toEqual([t.roles.membership_head, t.roles.finance_head, t.roles.asset_head, t.roles.education_head].sort());
    source.roleHolders = [];
    expect(studentResponsibilities(source, pupil, year)).toEqual([]);
  });
  it('hides contribution amounts from membership profiles but preserves chairperson access and stored amounts', () => {
    const source = fixture(), contribution = source.contributions[0];
    if (!contribution) throw new Error('Missing contribution');
    source.contributions = [{ ...contribution, studentId: 'pupil', amount: 12345.67 }];
    useDb.setState(source);
    const view = render(<StudentProfile id="pupil" academicYearId="ay-2019" embedded />);
    expect(screen.queryByText(formatETB(12345.67))).not.toBeInTheDocument();
    expect(useDb.getState().contributions[0]?.amount).toBe(12345.67);
    view.unmount();
    useDb.setState({ users: source.users.map(user => ({ ...user, role: 'school_manager' })) });
    render(<StudentProfile id="pupil" academicYearId="ay-2019" embedded />);
    expect(screen.getByText(formatETB(12345.67))).toBeInTheDocument();
  });
});
