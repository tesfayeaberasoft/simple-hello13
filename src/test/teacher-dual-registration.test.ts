import { describe, expect, it } from 'vitest';
import { am } from '@/i18n/am';
import { navFor, workspaceNavFor } from '@/components/layout/nav-config';
import { externalTeacherUsername, studentTeacherIdentity, teacherWorkspaceAllows, teachingPageAllowed } from '@/lib/rules/teacher-registration';
import type { Student, User } from '@/types/models';

const tenant = { id: 't1', slug: 's1' };
const student = { id: 'st1', status: 'active', tenant_id: 't1' } as unknown as Student;
const user = { id: 'u1', role: 'student', studentId: 'st1', tenantId: 't1' } as unknown as User;

describe('dual teacher registration', () => {
  it('keeps distinct labels for the teachers page and teacher workspace', () => {
    const e = (am as unknown as { phase2: { education: Record<string, string> } }).phase2.education;
    expect(e['teachersPage']).toBe('የመምህራን ፔጅ');
    expect(e['teacherWorkspace']).toBe('የመምህር ወርክስፔስ');
  });
  it('links an existing student to their own account (one identity)', () => {
    const r = studentTeacherIdentity('st1', [student], [user], [], tenant);
    expect(r.ok && r.user.id).toBe('u1');
  });
  it('rejects a student from another school', () => {
    expect(studentTeacherIdentity('st1', [student], [user], [], { id: 't2', slug: 's2' }).ok).toBe(false);
  });
  it('generates valid unique usernames without spaces and resolves collisions', () => {
    const existing = [{ ...user, role: 'teacher' as const, username: 'Teacher 001 ' }, { ...user, id: 'u2', role: 'teacher' as const, username: 'teacher001' }];
    expect(externalTeacherUsername('መም-001', existing, 't1')).toBe('teacher001-2');
    expect(externalTeacherUsername('መም-002', existing, 't1')).toBe('teacher002');
    expect(externalTeacherUsername('መም-001', existing, 't2')).toBe('teacher001');
  });
  it('lets an external teacher open every allowed teacher menu, not only score entry', () => {
    for (const page of ['education', 'dashboard', 'attendance', 'announcements', 'classes']) expect(teacherWorkspaceAllows({ role: 'teacher', teacherOnly: true }, `/s1/${page}`)).toBe(true);
    expect(teacherWorkspaceAllows({ role: 'teacher', teacherOnly: true }, '/s1/students')).toBe(false);
    expect(teacherWorkspaceAllows({ role: 'teacher', teacherOnly: true }, '/s1/events')).toBe(false);
    expect(teacherWorkspaceAllows({ role: 'teacher', teacherOnly: true }, '/s1/mezmur-library')).toBe(false);
    expect(teachingPageAllowed('/s1/events')).toBe(true);
    expect(teachingPageAllowed('/s1/events', true)).toBe(false);
    const externalMenu = workspaceNavFor('teacher', false, undefined, [], undefined, true).map(i => i.key);
    expect(externalMenu).not.toContain('events');
    expect(externalMenu).not.toContain('mezmur');
    expect(externalMenu).toEqual(expect.arrayContaining(['dashboard', 't-scores', 'classes', 'attendance', 'announcements', 'tasks']));
    expect(navFor('teacher').map(i => i.key)).toEqual(expect.arrayContaining(['events', 'mezmur']));
  });
});
