import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TasksPage } from '@/components/tasks/TasksPage';
import { DepartmentWorkspaceContext } from '@/context/department-workspace';
import { leadershipNavFor, navFor, teachingNavFor } from '@/components/layout/nav-config';
import { useDb, tenantSeedData } from '@/stores/db';
import { useTenant } from '@/stores/tenant';
import { useAuth } from '@/stores/auth';
import { useSyncQueue } from '@/lib/sync-queue';
import { departmentWorkspaceActor, workspaceAssignments } from '@/lib/rules/department-workspace';
import { todayIso } from '@/lib/ethiopian-calendar';
import { t } from '@/i18n';
import { clear } from 'idb-keyval';

vi.mock('@/hooks/use-scoped-path', () => ({ useScopedPath: () => (path: string) => path }));

const school = useTenant.getState().getSchool('baja');
if (!school) throw new Error('Missing school');
const tenant = { id: school.id, slug: school.slug };
function head() {
  const db = useDb.getState();
  const department = db.departments.find(d => d.standardKey === 'education');
  const user = db.users.find(u => u.id === department?.headUserId);
  if (!department || !user) throw new Error('Missing education head');
  const actor = departmentWorkspaceActor(user, workspaceAssignments(db.leadershipAssignments, db.leadershipPositions, db.roleHolders), db.departments, tenant, todayIso(), department.id, db.leadershipPolicies);
  if (!actor) throw new Error('Missing presentation actor');
  return { user, actor, department };
}
beforeEach(async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.restoreAllMocks(); localStorage.clear(); await clear(); useAuth.getState().clear(); useSyncQueue.getState().reset();
  useDb.getState().activateTenant(school);
  useDb.setState({ ...tenantSeedData(school), tenantId: tenant.id, tenantSlug: tenant.slug });
  useAuth.getState().setSession(head().user.id, 'test-session', tenant.slug);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); useSyncQueue.getState().reset(); });

describe('Education head task discovery and teacher readback', () => {
  it('exposes one task destination for both standalone and student-head workspaces', () => {
    expect(navFor('education_head').filter(n => n.to === '/tasks')).toHaveLength(1);
    const { department } = head();
    const db = useDb.getState();
    const holder = workspaceAssignments(db.leadershipAssignments, db.leadershipPositions, db.roleHolders).find(a => a.departmentId === department.id);
    expect(leadershipNavFor(holder, db.departments).find(n => n.tab === 'department-tasks')).toMatchObject({ to: '/department', dept: department.id, perm: 'tasks.view' });
  });
  it('assigns to both teacher types offline, survives reload and lets each recipient update only their copy', async () => {
    const { user, actor, department } = head();
    const db = useDb.getState();
    const student = db.students.find(s => s.status === 'active' && !db.leadershipAssignments.some(a => a.studentId === s.id));
    if (!student) throw new Error('Missing student');
    const studentUser = { ...user, id: 'student-task-teacher', username: 'studenttaskteacher', studentId: student.id, fullName: student.fullName };
    useDb.setState({ users: [...db.users, studentUser] });
    expect(useDb.getState().saveTeacher({ studentId: student.id, fullName: student.fullName, phone: student.phone, gender: student.gender, status: 'active', classIds: [], joinDate: todayIso() }).ok).toBe(true);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<DepartmentWorkspaceContext.Provider value={{ actor, departmentId: department.id, departmentKey: 'education' }}><TasksPage /></DepartmentWorkspaceContext.Provider>);
    fireEvent.click(screen.getAllByRole('button', { name: t.actions.create })[0] ?? screen.getByRole('button', { name: t.actions.create }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(t.workspace.title), { target: { value: 'የሁለት መምህራን ዕቅድ' } });
    const external = useDb.getState().users.find(u => u.id === 'u-teacher');
    if (!external) throw new Error('Missing external teacher');
    fireEvent.click(dialog.getByRole('checkbox', { name: external.fullName }));
    fireEvent.click(dialog.getByRole('checkbox', { name: studentUser.fullName }));
    fireEvent.click(dialog.getByRole('button', { name: t.actions.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const tasks = useDb.getState().tasks.filter(task => task.title === 'የሁለት መምህራን ዕቅድ');
    expect(tasks).toHaveLength(2);
    expect(tasks.map(task => task.assigneeUserId).sort()).toEqual([studentUser.id, 'u-teacher'].sort());
    expect(tasks.every(task => task.tenant_id === school.id && task.schoolSlug === school.slug && task.departmentId === department.id)).toBe(true);
    expect(useSyncQueue.getState().items.filter(item => item.kind === 'task_create')).toHaveLength(2);
    cleanup();
    await act(async () => { await useDb.persist.rehydrate(); });
    for (const recipient of ['u-teacher', studentUser.id]) {
      await act(async () => { useAuth.getState().setSession(recipient, 'test-session', tenant.slug); });
      render(<TasksPage />);
      expect(screen.getAllByRole('heading', { name: 'የሁለት መምህራን ዕቅድ' })).toHaveLength(1);
      const own = tasks.find(task => task.assigneeUserId === recipient);
      const other = tasks.find(task => task.assigneeUserId !== recipient);
      if (!own || !other) throw new Error('Missing assignments');
      expect(useDb.getState().updateTaskStatus(other.id, 'Completed').ok).toBe(false);
      fireEvent.click(screen.getByRole('heading', { name: 'የሁለት መምህራን ዕቅድ' }));
      fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(t.workspace.status), { target: { value: 'Completed' } });
      await waitFor(() => expect(useDb.getState().tasks.find(task => task.id === own.id)?.status).toBe('Completed'));
      cleanup();
    }
    await act(async () => { useAuth.getState().setSession(user.id, 'test-session', tenant.slug); });
    await useSyncQueue.getState().load();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 2, failed: 0 });
    expect(useDb.getState().tasks.filter(task => task.title === 'የሁለት መምህራን ዕቅድ')).toHaveLength(2);
    const teacher = useDb.getState().users.find(u => u.id === 'u-teacher');
    expect(teachingNavFor(teacher, useDb.getState().teachers, school.id, school.slug, navFor('teacher', true)).some(n => n.to === '/tasks')).toBe(true);
  });
});