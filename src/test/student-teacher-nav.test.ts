import { describe, expect, it } from "vitest";
import { navFor, teachingNavFor, STUDENT_ONLY_IN_TEACHING, navLinkCanBeActive } from "@/components/layout/nav-config";
import { studentTeachingActor, teachingPageAllowed } from '@/lib/rules/teacher-registration';
import type { Teacher, User } from "@/types/models";

const user = { id: "u1", role: "student", studentId: "s1", active: true, tenantId: "t1" } as unknown as User;
const row = { id: "tc1", userId: "u1", studentId: "s1", tenant_id: "t1", status: "active", classIds: [] } as unknown as Teacher;

describe("የመምህር ገጼን ክፈት", () => {
  it("opens teacher menus with a way back, not the education department dashboard", () => {
    const items = teachingNavFor(user, [row], "t1", null, [], true);
    expect(items.filter(i => i.key !== 'ld-back').map(i => i.key)).toEqual(navFor('teacher').map(i => i.key).filter(k => !STUDENT_ONLY_IN_TEACHING.includes(k)));
    expect(items.find(i => i.key === 'dashboard')).toMatchObject({ to: '/dashboard', mode: 'teacher' });
    expect(items.find(i => i.key === 'classes')).toMatchObject({ to: '/classes', mode: 'teacher' });
    expect(items.find(i => i.key === 'attendance')).toMatchObject({ to: '/attendance', mode: 'teacher' });
    expect(items.find(i => i.key === 't-scores')).toMatchObject({ to: '/education', tab: 'scores', mode: 'teacher' });
    expect(items.some((i) => i.key === "e-home" || i.tab === "teachers")).toBe(false);
    expect(items.find(i => i.key === 'ld-back')).toMatchObject({ to: '/dashboard' });
    expect(items.find(i => i.key === 'ld-back')?.mode).toBeUndefined();
  });
  it("gives no teacher menus once teaching ends", () => {
    expect(teachingNavFor(user, [{ ...row, status: "inactive" } as Teacher], "t1", null, [], true)).toEqual([]);
  });
  it('derives a full teacher actor without changing the saved student identity', () => {
    expect(studentTeachingActor(user, [row], 't1', null)).toMatchObject({ id: 'u1', studentId: 's1', role: 'teacher', classIds: [] });
    expect(user.role).toBe('student');
    expect(studentTeachingActor(user, [{ ...row, status: 'inactive' }], 't1', null)).toBeUndefined();
  });
  it('rejects another school and limits teaching mode to existing teacher pages', () => {
    expect(studentTeachingActor(user, [row], 't2', null)).toBeUndefined();
    expect(studentTeachingActor({ ...user, schoolSlug: 'baja' }, [row], 't1', 'other')).toBeUndefined();
    expect(teachingPageAllowed('/baja/classes')).toBe(true);
    expect(teachingPageAllowed('/baja/admin')).toBe(false);
    expect(teachingPageAllowed('/baja/students')).toBe(false);
  });
});

describe("teaching workspace menu layout", () => {
  const items = teachingNavFor(user, [row], "t1", null, [], true);
  it("puts the return link first", () => {
    expect(items[0]?.key).toBe("ld-back");
  });
  it("never highlights the return link together with the teacher dashboard", () => {
    expect(navLinkCanBeActive("ld-back")).toBe(false);
    expect(navLinkCanBeActive("dashboard")).toBe(true);
  });
  it("leaves out events, mezmur and announcements", () => {
    for (const k of ["events", "mezmur", "announcements"]) expect(items.some(i => i.key === k)).toBe(false);
  });
});
