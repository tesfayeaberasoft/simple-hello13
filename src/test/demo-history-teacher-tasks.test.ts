import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tenantSeedData, migrateDbData, useDb, type DbData } from '@/stores/db';
import { useTenant } from '@/stores/tenant';
import { useAuth } from '@/stores/auth';
import { useSyncQueue, submitOrQueue } from '@/lib/sync-queue';
import { getHistoricalData } from '@/features/historical-data/services/historicalDataService';
import { departmentWorkspaceActor, leadershipScopeFor, workspaceAssignments } from '@/lib/rules/department-workspace';
import { seedDemoDepartmentHeads } from '@/lib/rules/demo-department-heads';
import { taskRecipients, taskVisibleToUser, type TaskInput } from '@/lib/rules/tasks';
import { studentTeachingAppointmentBlocked } from '@/lib/rules/teacher-registration';
import type { DepartmentKey } from '@/features/historical-data/types/historicalData';
import { todayIso } from '@/lib/ethiopian-calendar';

const school = useTenant.getState().getSchool('baja');
if (!school) throw new Error('Missing demo school');
const tenant = { id: school.id, slug: school.slug };
const seed = () => tenantSeedData(school);
function educationUser(data: Pick<DbData,'users'|'departments'> = useDb.getState()) {
  const department = data.departments.find(d => d.standardKey === 'education');
  const user = data.users.find(u => u.id === department?.headUserId);
  if (!department || !user) throw new Error('Missing education head');
  return { user, department };
}
beforeEach(() => {
  vi.restoreAllMocks(); localStorage.clear(); useAuth.getState().clear();
  useDb.getState().activateTenant(school);
  useDb.setState({ ...seed(), tenantId: tenant.id, tenantSlug: tenant.slug });
  useSyncQueue.getState().reset();
  useAuth.getState().setSession(educationUser().user.id, 'demo-test-session', tenant.slug);
});

describe('demo registered student heads and historical records', () => {
  it.each(['membership','communication','secretary','arts'] as DepartmentKey[])('%s head has isolated sample history', key => {
    const data = seed();
    const department = data.departments.find(d => d.standardKey === key);
    const user = data.users.find(u => u.id === department?.headUserId);
    if (!user) throw new Error('Missing department student');
    const scope = leadershipScopeFor(user, workspaceAssignments(data.leadershipAssignments, data.leadershipPositions, data.roleHolders), data.departments, tenant.id, todayIso(), data.leadershipPolicies);
    expect(scope.departmentIds).toEqual([department?.id]);
    const history = getHistoricalData({ tenantId: tenant.id, schoolSlug: tenant.slug, role: user.role, ownDepartments: [key] });
    expect(history.departments).toHaveLength(10);
    expect(history.leadership.length).toBeGreaterThan(0);
    expect(history.departments.every(r => r.isSample && r.department === key && r.tenantId === tenant.id && r.schoolSlug === tenant.slug)).toBe(true);
    expect(getHistoricalData({ tenantId: 'other', schoolSlug: 'other', role: 'student', ownDepartments: [key] }).departments).toEqual([]);
  });
  it('links every head including finance and assets to an active registered student', () => {
    const data = seed();
    expect(data.departments.length).toBeGreaterThanOrEqual(9);
    for (const department of data.departments) {
      const user = data.users.find(u => u.id === department.headUserId);
      expect(user?.role).toBe('student');
      expect(data.students.some(s => s.id === user?.studentId && s.status === 'active' && s.tenantId === tenant.id && s.schoolSlug === tenant.slug)).toBe(true);
    }
    expect(data.users.find(u => u.id === 'u-finance')?.role).toBe('student');
    expect(data.users.find(u => u.id === 'u-asset')?.role).toBe('student');
  });
  it('migrates demo heads once without altering recorded amounts, scores, teachers or credentials', () => {
    const data = seed();
    const before = JSON.stringify([data.transactions,data.assets,data.assessments,data.teachers,data.users]);
    const upgraded = migrateDbData(data, 16, tenant.slug);
    seedDemoDepartmentHeads(upgraded, tenant.id, tenant.slug);
    expect(JSON.stringify([upgraded.transactions,upgraded.assets,upgraded.assessments,upgraded.teachers,upgraded.users])).toBe(before);
    expect(new Set(upgraded.leadershipAssignments.map(a => a.id)).size).toBe(upgraded.leadershipAssignments.length);
  });
  it('does not seed a real school or revive an ended demo head', () => {
    const real = tenantSeedData({ id: 'other', slug: 'other', schoolName: 'ሌላ ትምህርት ቤት' });
    expect(real.students).toEqual([]); expect(real.leadershipAssignments).toEqual([]);
    const data = seed(); const department = data.departments.find(d => d.standardKey === 'arts');
    if (!department) throw new Error('Missing arts department');
    const row = data.leadershipAssignments.find(a => a.departmentId === department.id);
    if (!row) throw new Error('Missing assignment');
    row.status = 'removed'; row.endDate = '2026-12-01';
    delete department.headUserId;
    seedDemoDepartmentHeads(data, tenant.id, tenant.slug);
    expect(data.leadershipAssignments.filter(a => a.departmentId === department.id && a.status === 'active')).toEqual([]);
  });
});

describe('education teacher tasks', () => {
  const input = (id: string): TaskInput => ({ id, title: 'የትምህርት ዕቅድ ማዘጋጀት', description: '', assigneeName: '', assigneeUserId: 'u-teacher', dueDate: '2026-12-20', status: 'Pending', priority: 'normal', tenant_id: tenant.id, schoolSlug: tenant.slug });
  it('allows Education heads to assign active external and student teachers and recipients to read their tasks', () => {
    const db = useDb.getState(); const { user, department } = educationUser();
    const student = db.students.find(s => s.status === 'active' && !db.leadershipAssignments.some(a => a.studentId === s.id));
    if (!student) throw new Error('Missing student');
    const account = { ...user, id: 'student-teacher', studentId: student.id, username: 'studentteacher' };
    useDb.setState({ users: [...db.users, account] });
    const teaching = useDb.getState().saveTeacher({ studentId: student.id, fullName: student.fullName, phone: student.phone, gender: student.gender, status: 'active', classIds: [], joinDate: todayIso() });
    expect(teaching.ok).toBe(true);
    const actor = departmentWorkspaceActor(user, workspaceAssignments(db.leadershipAssignments,db.leadershipPositions,db.roleHolders),db.departments,tenant,todayIso(),department.id,db.leadershipPolicies);
    if (!actor) throw new Error('Missing workspace actor');
    expect(taskRecipients(actor,useDb.getState().users,useDb.getState().teachers,db.students,tenant).map(u => u.id)).toEqual(expect.arrayContaining(['u-teacher',account.id]));
    for (const recipient of ['u-teacher', account.id]) {
      const result = useDb.getState().addTask({ ...input(recipient), assigneeUserId: recipient });
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.error);
      expect(result.value.departmentId).toBe(department.id);
      const receiving = useDb.getState().users.find(u => u.id === recipient);
      if (!receiving) throw new Error('Missing recipient');
      expect(taskVisibleToUser(result.value,receiving)).toBe(true);
      expect(taskVisibleToUser(result.value,{ ...receiving,id:'other' })).toBe(false);
    }
  });
  it('queues offline, reads back, updates as the assigned teacher and replays once', async () => {
    vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
    expect(await submitOrQueue({kind:'task_create',data:input('offline-teacher-task')},'task')).toEqual({ok:true,queued:true});
    expect(useDb.getState().tasks.filter(t => t.id === 'offline-teacher-task')).toHaveLength(1);
    vi.spyOn(navigator,'onLine','get').mockReturnValue(true);
    expect(await useSyncQueue.getState().syncNow()).toEqual({synced:1,failed:0});
    expect(useDb.getState().tasks.filter(t => t.id === 'offline-teacher-task')).toHaveLength(1);
    useAuth.getState().setSession('u-teacher','demo-test-session',tenant.slug);
    expect(useDb.getState().updateTaskStatus('offline-teacher-task','Completed').ok).toBe(true);
    expect(useDb.getState().tasks.find(t => t.id === 'offline-teacher-task')?.status).toBe('Completed');
  });
  it('rejects other-school recipients, unrelated users and revoked education heads', () => {
    expect(useDb.getState().addTask({...input('other'), schoolSlug:'other'}).ok).toBe(false);
    expect(useDb.getState().addTask({...input('manager'),assigneeUserId:'u-manager'}).ok).toBe(false);
    useDb.setState({ leadershipAssignments: useDb.getState().leadershipAssignments.map(a => ({...a,status:'removed'})) });
    expect(useDb.getState().addTask(input('revoked')).ok).toBe(false);
  });
});

describe('student teacher multiple appointment policy', () => {
  it('blocks an active leader when disabled with the exact requested message and succeeds when enabled', () => {
    const db = useDb.getState(); const head = db.users.find(u => u.id === db.departments.find(d => d.standardKey === 'arts')?.headUserId);
    const student = db.students.find(s => s.id === head?.studentId);
    if (!student) throw new Error('Missing arts head');
    const draft = { studentId:student.id,fullName:student.fullName,phone:student.phone,gender:student.gender,status:'active' as const,classIds:[],joinDate:todayIso() };
    expect(useDb.getState().saveTeacher(draft)).toEqual({ok:false,error:'ከአንድ በላይ ሹመት አይፈቀድም'});
    useDb.setState({ leadershipPolicies:db.leadershipPolicies.map(p => ({...p,allowMultipleAssignments:true,maxActiveAssignments:4})) });
    const saved = useDb.getState().saveTeacher(draft);
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error(saved.error);
    expect(saved.value.studentId).toBe(student.id);
    expect(useDb.getState().users.find(u => u.id === head?.id)?.role).toBe('student');
    useDb.setState({leadershipPolicies:db.leadershipPolicies});
    expect(useDb.getState().saveTeacher({...saved.value,phone:'unchanged'}).ok).toBe(true);
    expect(useDb.getState().saveTeacher({...saved.value,status:'inactive'}).ok).toBe(true);
    expect(useDb.getState().saveTeacher({...saved.value,status:'active'}).ok).toBe(false);
  });
  it('counts advisory overdue appointments but ignores ended, future and foreign appointments', () => {
    const data = seed(); const appointment = data.leadershipAssignments[0];
    if (!appointment) throw new Error('Missing fixture');
    const source = {...data,roleHolders:[],leadershipAssignments:[{...appointment,expectedEndDate:'2026-01-01'}]};
    expect(studentTeachingAppointmentBlocked(appointment.studentId,{status:'active'},undefined,source,tenant.id,todayIso())).toBe(true);
    for (const changed of [{status:'completed' as const},{startDate:'2030-01-01'},{tenant_id:'foreign'}]) {
      expect(studentTeachingAppointmentBlocked(appointment.studentId,{status:'active'},undefined,{...source,leadershipAssignments:[{...appointment,...changed}]},tenant.id,todayIso())).toBe(false);
    }
  });
});