import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { leadershipNavFor } from '@/components/layout/nav-config';
import { assetDepartmentView, departmentNavActive, developmentView, financeDepartmentView } from '@/lib/rules/department-navigation';
import { departmentWorkspaceActor, workspaceAssignments, DEPARTMENT_ROLES } from '@/lib/rules/department-workspace';
import { can, type Permission } from '@/lib/permissions';
import { emptyRecord } from '@/lib/rules/phase3';
import { useDb } from '@/stores/db';
import { useAuth } from '@/stores/auth';
import { useTenant } from '@/stores/tenant';
import { useUi } from '@/stores/ui';
import { submitOrQueue, useSyncQueue } from '@/lib/sync-queue';
import type { DepartmentKey } from '@/lib/rules/leadership-assignments';
import type { Department, RoleHolder, User } from '@/types/models';

const tenant = { id: 'school-baja', slug: 'baja' }, today = '2026-12-03';
const user: User = { id: 'student-operator', studentId: 's-1', role: 'student', active: true,
  tenantId: tenant.id, schoolSlug: tenant.slug, username: 'operator', fullName: 'ተማሪ',
  email: '', phone: '', failedLogins: 0, createdAt: today };
const department = (key: DepartmentKey): Department => ({ id: `dept-${key}`, standardKey: key,
  tenant_id: tenant.id, name: key, description: '', leaderName: '', color: '', icon: '', active: true });
const holder = (key: DepartmentKey): RoleHolder & { departmentId: string } => ({ id: `assignment-${key}`, tenant_id: tenant.id,
  studentId: 's-1', departmentId: `dept-${key}`, status: 'active', since: '2026-01-01',
  roleTitle: 'ኃላፊ', meetingsHeld: 0, meetingsAttended: 0 });
const cases: Array<[DepartmentKey, string[], Permission]> = [
  ['membership', ['', 'members', 'membership-attendance', 'followUp', 'lifecycle', 'department-report'], 'membership.manage'],
  ['education', ['', 'teachers', 'timetable', 'attendance', 'scores', 'department-tasks', 'department-report'], 'education.manage'],
  ['finance', ['dashboard', 'finance-overview', 'department-tasks', 'department-report'], 'finance.record'],
  ['assets', ['dashboard', 'assets-overview', 'department-tasks', 'department-report'], 'assets.manage'],
  ['development', ['', 'projects', '', 'department-report'], 'development.manage'],
  ['mezmur', ['', 'songs', 'practices', 'media', '', 'department-report'], 'mezmur.manage'],
  ['arts', ['', 'programs', 'rehearsals', 'completed', '', 'department-report'], 'arts.manage'],
  ['communication', ['', 'announcements', 'scheduled', 'history', '', 'department-report'], 'communication.manage'],
  ['secretary', ['', 'meetings', 'minutes', 'documents', 'members', 'department-report'], 'secretary.manage'],
];

describe('assigned department operational capabilities', () => {
  it.each([
    [undefined, 'dashboard', 'ld-finance-dashboard'],
    ['overview', 'dashboard', 'ld-finance-dashboard'],
    ['dashboard', 'dashboard', 'ld-finance-dashboard'],
    ['finance-overview', 'finance', 'ld-finance'],
    ['ledger', 'finance', 'ld-finance'],
    ['transfers', 'finance', 'ld-finance'],
    ['contributions', 'finance', 'ld-finance'],
    ['reconciliation', 'finance', 'ld-finance'],
    ['review', 'finance', 'ld-finance'],
    ['department-tasks', 'tasks', 'ld-finance-tasks'],
    ['department-report', 'reports', 'ld-report'],
  ])('resolves Finance tab %s to its page and exactly one destination', (tab, view, destination) => {
    const dept = department('finance');
    const nav = leadershipNavFor(holder('finance'), [dept], today);
    expect(financeDepartmentView(tab)).toBe(view);
    expect(nav.filter(item => departmentNavActive(item.tab, tab, item.dept, dept.id)).map(item => item.key)).toEqual([destination]);
  });
  it.each([
    [undefined, 'dashboard', 'ld-assets-dashboard'],
    ['overview', 'dashboard', 'ld-assets-dashboard'],
    ['dashboard', 'dashboard', 'ld-assets-dashboard'],
    ['assets-overview', 'assets', 'ld-assets'],
    ['inventory', 'assets', 'ld-assets'],
    ['categories', 'assets', 'ld-assets'],
    ['issues', 'assets', 'ld-assets'],
    ['maintenance', 'assets', 'ld-assets'],
    ['allocations', 'assets', 'ld-assets'],
    ['history', 'assets', 'ld-assets'],
    ['department-tasks', 'tasks', 'ld-assets-tasks'],
    ['department-report', 'reports', 'ld-report'],
  ])('resolves Asset tab %s to its page and exactly one destination', (tab, view, destination) => {
    const dept = department('assets');
    const nav = leadershipNavFor(holder('assets'), [dept], today);
    expect(assetDepartmentView(tab)).toBe(view);
    expect(nav.filter(item => departmentNavActive(item.tab, tab, item.dept, dept.id)).map(item => item.key)).toEqual([destination]);
  });
  it('gives an Asset student head the four operational labels plus scoped history', () => {
    const nav = leadershipNavFor(holder('assets'), [department('assets')], today);
    expect(nav.map(item => item.label)).toEqual(['ዳሽቦርድ', 'ንብረት', 'ተግባራት', 'ሪፖርቶች', 'ታሪካዊ መረጃ']);
  });
  it('selects only Development home and renders its dashboard with no tab', () => {
    const nav = leadershipNavFor(holder('development'), [department('development')], today);
    expect(nav.filter(item => item.to === '/department' && departmentNavActive(item.tab, undefined, item.dept, 'dept-development')).map(item => item.key)).toEqual(['ld-dashboard']);
    expect(developmentView(undefined)).toBe('dashboard');
  });
  it('selects only Development projects and renders its operational view with manage access', () => {
    const dept = department('development');
    const nav = leadershipNavFor(holder('development'), [dept], today);
    expect(nav.filter(item => item.to === '/department' && departmentNavActive(item.tab, 'projects', item.dept, dept.id)).map(item => item.key)).toEqual(['ld-development']);
    expect(developmentView('projects')).toBe('projects');
    expect(can(departmentWorkspaceActor(user, [holder('development')], [dept], tenant, today, dept.id)?.role, 'development.manage')).toBe(true);
  });
  it('never highlights a link belonging to a different selected department', () => {
    expect(departmentNavActive('projects', 'projects', 'dept-development', 'dept-other')).toBe(false);
  });
  it.each(cases)('%s exposes all its operational destinations under the selected department', (key, tabs, permission) => {
    const dept = department(key), assignment = holder(key);
    const nav = leadershipNavFor(assignment, [dept], today);
    expect(nav.filter(item => item.key !== 'ld-historical').map(item => item.tab ?? '')).toEqual(tabs);
    expect(nav.filter(item => !['ld-announcements', 'ld-historical'].includes(item.key)).every(item => item.to === '/department' && item.dept === dept.id)).toBe(true);
    expect(nav.find(item => item.key === 'ld-historical')).toMatchObject({ to: '/history', label: 'ታሪካዊ መረጃ', group: 'department' });
    expect(nav.map(item => item.key)).not.toEqual(expect.arrayContaining(['ld-members','ld-schedule','ld-reports','ld-history']));
    const actor = departmentWorkspaceActor(user, [assignment], [dept], tenant, today, dept.id);
    expect(actor?.role).toBe(DEPARTMENT_ROLES[key]);
    expect(can(actor?.role, permission)).toBe(true);
    expect(user.role).toBe('student');
    expect(actor?.studentId).toBe('s-1');
  });
  it.each(['communication', 'arts', 'mezmur', 'development'] as const)('adds announcements under department management for the %s head', key => {
    const dept = department(key);
    const item = leadershipNavFor(holder(key), [dept], today).find(nav => nav.key === 'ld-announcements');
    expect(item).toMatchObject({ to: '/announcements', dept: dept.id, group: 'department', label: 'ማስታወቂያዎች' });
  });
  it('grants Development publishing while withholding announcements from unrelated departments', () => {
    expect(can('development_head', 'announcements.create_department')).toBe(true);
    expect(can('development', 'announcements.create_department')).toBe(true);
    const membership = department('membership');
    expect(leadershipNavFor(holder('membership'), [membership], today).some(nav => nav.key === 'ld-announcements')).toBe(false);
  });
  it('rejects ended assignments rather than offering another department', () => {
    const dept = department('communication'), assignment = { ...holder('communication'), status: 'completed' as const };
    expect(leadershipNavFor(assignment, [dept], today)).toEqual([]);
    expect(departmentWorkspaceActor(user, [assignment], [dept], tenant, today, dept.id)).toBeUndefined();
  });
  it('rejects foreign tenant departments even when the department ID matches', () => {
    const dept = { ...department('communication'), tenant_id: 'school-other' };
    expect(leadershipNavFor(holder('communication'), [dept], today)).toEqual([]);
  });
  it('rejects another school slug on the same student account', () => {
    const dept = department('communication');
    expect(departmentWorkspaceActor({ ...user, schoolSlug: 'other' }, [holder('communication')], [dept], tenant, today, dept.id)).toBeUndefined();
  });
  it('cannot use a communication assignment for arts actions', () => {
    const depts = [department('communication'), department('arts')];
    expect(departmentWorkspaceActor(user, [holder('communication')], depts, tenant, today, 'dept-arts')).toBeUndefined();
    const actor = departmentWorkspaceActor(user, [holder('communication')], depts, tenant, today, 'dept-communication');
    expect(can(actor?.role, 'arts.manage')).toBe(false);
  });
});

describe('student operational writes through the scoped queue', () => {
  beforeEach(() => {
    localStorage.clear();
    const school = useTenant.getState().getSchool('baja');
    if (!school) throw new Error('Missing school fixture');
    useDb.getState().activateTenant(school);
    const pupil = useDb.getState().students.find(s => s.id === 's-1');
    if (!pupil) throw new Error('Missing student fixture');
    useDb.setState({ users: [user], students: [{ ...pupil, tenantId: tenant.id, status: 'active' }],
      departments: [department('communication')], roleHolders: [holder('communication')],
      leadershipAssignments: [], leadershipPositions: [], leadershipPolicies: [], phase3Records: [] });
    useAuth.getState().setSession(user.id, 'test-session', tenant.slug);
    useSyncQueue.getState().reset();
    useUi.setState({ simulateOffline: true });
  });
  afterEach(() => { useUi.setState({ simulateOffline: false }); useSyncQueue.getState().reset(); useAuth.getState().clear(); });
  it('saves an assigned communication announcement offline without changing the saved student role', async () => {
    const record = { ...emptyRecord('message', tenant.id, 'student-message'), title: 'የክፍል መልዕክት', body: 'መልዕክት' };
    expect(await submitOrQueue({ kind: 'phase3_save', data: { record } }, record.title)).toMatchObject({ ok: true, queued: true });
    // Callers apply queued saves locally (RecordEditor/RecordDetail); mirror that here.
    expect(useDb.getState().savePhase3(record).ok).toBe(true);
    expect(useDb.getState().phase3Records.find(r => r.id === record.id)?.tenant_id).toBe(tenant.id);
    expect(useSyncQueue.getState().items[0]).toMatchObject({ tenant_id: tenant.id, school_slug: tenant.slug, user_id: user.id });
    expect(useDb.getState().users.find(u => u.id === user.id)?.role).toBe('student');
  });
  it('canonical ended history revokes writes despite a leftover legacy active link', () => {
    const legacy = holder('communication');
    useDb.setState({ leadershipAssignments: [{ id: legacy.id, tenant_id: tenant.id, studentId: 's-1', departmentId: legacy.departmentId, positionId: 'position', startDate: legacy.since, status: 'completed' }] });
    const db = useDb.getState();
    expect(workspaceAssignments(db.leadershipAssignments, [], [legacy]).every(h => h.status === 'completed')).toBe(true);
    const record = { ...emptyRecord('message', tenant.id, 'ended-message'), title: 'መልዕክት', body: 'መልዕክት' };
    expect(db.savePhase3(record).ok).toBe(false);
    expect(useDb.getState().phase3Records).toEqual([]);
  });
});