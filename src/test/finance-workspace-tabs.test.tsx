import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useUrlTab } from '@/hooks/use-url-tab';
import { workspaceNavFor, workspacePrimaryNavFor } from '@/components/layout/nav-config';
import type { Department, RoleHolder } from '@/types/models';

const router = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => router.navigate,
  useRouterState: () => router.search,
}));
const tabs = ['overview', 'ledger', 'transfers', 'contributions', 'reconciliation', 'review'] as const;
const department: Department = { id: 'finance-a', tenant_id: 'school-a', standardKey: 'finance', name: 'ፋይናንስ', description: '', leaderName: '', color: '', icon: '', active: true };
const assignment: RoleHolder = { id: 'head-a', tenant_id: 'school-a', studentId: 'student-a', departmentId: department.id, roleTitle: 'ኃላፊ', status: 'active', since: '2026-01-01', meetingsHeld: 0, meetingsAttended: 0 };
const today = '2026-12-07';

beforeEach(() => { router.search = {}; router.navigate.mockReset(); });

describe('Finance student workspace destinations', () => {
  it('round-trips the Finance overview without selecting the department dashboard or losing department scope', () => {
    router.search = { d: department.id, tab: 'finance-overview' };
    const { result } = renderHook(() => useUrlTab(tabs, 'overview', { overview: 'finance-overview' }));
    expect(result.current[0]).toBe('overview');
    act(() => result.current[1]('overview'));
    expect(router.navigate).toHaveBeenCalledWith({ to: '.', search: { d: department.id, tab: 'finance-overview' }, replace: true });
  });
  it.each(tabs.slice(1))('keeps %s inside the selected Finance department', tab => {
    router.search = { d: department.id, tab };
    const { result } = renderHook(() => useUrlTab(tabs, 'overview', { overview: 'finance-overview' }));
    expect(result.current[0]).toBe(tab);
    act(() => result.current[1](tab));
    expect(router.navigate).toHaveBeenCalledWith({ to: '.', search: { d: department.id, tab }, replace: true });
  });
  it('preserves the standalone Finance overview URL', () => {
    router.search = { tab: 'overview' };
    const { result } = renderHook(() => useUrlTab(tabs, 'overview'));
    act(() => result.current[1]('overview'));
    expect(router.navigate).toHaveBeenCalledWith({ to: '.', search: { tab: 'overview' }, replace: true });
  });
  it('offers the four Finance destinations, scoped history and a clean student exit', () => {
    const nav = workspaceNavFor('student', true, assignment, [department], today);
    expect(nav.map(item => [item.to, item.tab, item.dept])).toEqual([
      ['/department', 'dashboard', department.id], ['/department', 'finance-overview', department.id],
      ['/department', 'department-tasks', department.id], ['/department', 'department-report', department.id],
      ['/history', undefined, undefined], ['/dashboard', undefined, undefined],
    ]);
    expect(workspacePrimaryNavFor('student', true, assignment, [department], today).map(item => item.key)).toEqual(['ld-finance-dashboard', 'ld-finance', 'ld-finance-tasks', 'ld-back']);
    expect(workspaceNavFor('student', false, assignment, [department], today).some(item => item.key.startsWith('ld-'))).toBe(false);
  });
  it('withholds Finance destinations from ended appointments and foreign school records', () => {
    expect(workspaceNavFor('student', true, { ...assignment, status: 'completed' }, [department], today).map(item => item.key)).toEqual(['ld-back']);
    expect(workspaceNavFor('student', true, assignment, [{ ...department, tenant_id: 'school-b' }], today).map(item => item.key)).toEqual(['ld-back']);
  });
});