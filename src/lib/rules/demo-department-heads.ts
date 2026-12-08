import type { User } from '@/types/models';
import type { DbData } from '@/stores/db';
import { t } from '@/i18n';
import { isDemoTenant } from './tenant-data';
import { inTenant } from './login';

/** Add missing demo appointments only; never revive an ended appointment or replace a real head. */
export function seedDemoDepartmentHeads(data: Partial<DbData>, tenantId: string, schoolSlug: string): void {
  if (!isDemoTenant(schoolSlug)) return;
  const tenant = { id: tenantId, slug: schoolSlug };
  const year = data.academicYears?.find(y => y.status === 'active');
  if (!year) return;
  data.users ??= [];
  data.leadershipPositions ??= [];
  data.leadershipAssignments ??= [];
  const occupied = new Set(data.leadershipAssignments.filter(a => a.tenant_id === tenantId && a.status === 'active').map(a => a.studentId));
  for (const dept of data.departments ?? []) {
    if (dept.tenant_id !== tenantId || dept.active === false || dept.headUserId) continue;
    const positionId = `${tenantId}-demo-head-position-${dept.id}`;
    const assignmentId = `${tenantId}-demo-head-assignment-${dept.id}`;
    const current = data.leadershipAssignments.find(a => a.tenant_id === tenantId && a.departmentId === dept.id && a.status === 'active');
    if (!current && data.leadershipAssignments.some(a => a.id === assignmentId)) continue;
    const student = data.students?.find(s => s.status === 'active' && inTenant(s, tenant) && (current ? s.id === current.studentId : !occupied.has(s.id) && !(data.teachers ?? []).some(teacher => teacher.tenant_id === tenantId && teacher.studentId === s.id && teacher.status === 'active')));
    if (!student) continue;
    const legacyId = dept.standardKey === 'finance' ? 'u-finance' : dept.standardKey === 'assets' ? 'u-asset' : undefined;
    const legacy: User | undefined = legacyId ? data.users.find(u => u.id === legacyId && inTenant(u, tenant) && !u.studentId && (u.role === 'finance' || u.role === 'asset')) : undefined;
    let user: User | undefined = data.users.find(u => u.role === 'student' && u.studentId === student.id && u.active && inTenant(u, tenant));
    if (!user) {
      user = { ...(legacy ?? { id: `${tenantId}-demo-head-${dept.id}`, username: student.username ?? `demo${student.id.replace(/\W/g, '')}`, email: '', failedLogins: 0, createdAt: student.joinDate }), fullName: student.fullName, phone: student.phone, role: 'student', studentId: student.id, active: true, tenantId, schoolSlug };
      data.users = legacy ? data.users.map(u => u.id === legacy.id ? user ?? u : u) : [...data.users, user];
    }
    if (!current) {
      if (!data.leadershipPositions.some(p => p.id === positionId)) data.leadershipPositions.push({ id: positionId, tenant_id: tenantId, departmentId: dept.id, name: `${dept.name} · ${t.organization.head}`, active: true, studentRequired: true });
      data.leadershipAssignments.push({ id: assignmentId, tenant_id: tenantId, studentId: student.id, departmentId: dept.id, positionId, startDate: year.startDate, status: 'active', notes: t.membershipLeadership.sampleNote });
    }
    dept.headUserId = user.id;
    dept.leaderName = student.fullName;
    occupied.add(student.id);
  }
}