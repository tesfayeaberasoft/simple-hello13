import type { Phase3Kind, Phase3Module, Phase3Record } from '@/types/phase3';
import type { Student, User, RoleHolder } from '@/types/models';
import { can, type Permission } from '@/lib/permissions';
import { t } from '@/i18n';
import { EMPTY_LEADERSHIP_SCOPE, type LeadershipScope } from './department-workspace';
import { isAssignmentActive } from './leadership-assignments';
import { todayIso } from '@/lib/ethiopian-calendar';
import { canViewHistory, historicalAccess } from '@/features/historical-data/rules/historicalRules';
import type { DepartmentKey } from '@/features/historical-data/types/historicalData';
export const moduleKinds: Record<Phase3Module, readonly Phase3Kind[]> = {
  mezmur: ['song','practice','media'], arts: ['program','rehearsal'], communication: ['message'], secretary: ['meeting','minutes','document','card'],
};
export const modulePermission: Record<Phase3Module, Permission> = { mezmur:'mezmur.view',arts:'arts.view',communication:'communication.view',secretary:'secretary.view' };
export const managePermission: Record<Phase3Module, Permission> = { mezmur:'mezmur.manage',arts:'arts.manage',communication:'communication.manage',secretary:'secretary.manage' };
export function moduleForKind(kind: Phase3Kind): Phase3Module { return kind === 'song'||kind === 'practice'||kind === 'media' ? 'mezmur' : kind === 'program'||kind === 'rehearsal' ? 'arts' : kind === 'message' ? 'communication' : 'secretary'; }
export function emptyRecord(kind: Phase3Kind, tenantId: string, id: string, user?: Pick<User,'id'|'fullName'>): Phase3Record {
  return { id,tenant_id:tenantId,kind,title:'',body:'',category:'',date:'',startTime:'09:00',endTime:'10:00',location:'',ownerId:'',participantIds:[],linkedId:'',status:kind==='message'?'draft':'planned',progress:0,url:'',attachmentKey:'',confidential:false,version:1,versions:[],memberId:'',issueDate:'',targetType:'all',targetIds:[],readBy:[],authorId:user?.id??'',authorName:user?.fullName??t.phase3.samples.author,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),actions:[] };
}
const SHARED_SEGMENTS = new Set(['mezmur-library', 'announcements', 'events', 'tasks']);
const CHAIRPERSON_HIDDEN_DEPARTMENTS = new Set(['mezmur', 'arts', 'communication', 'secretary']);

export function workspaceAllows(role: User['role'] | undefined, path: string, ownHistoryDepartments: readonly DepartmentKey[] = []): boolean {
  const segments = path.split('/').filter(Boolean);
  const segment = segments.at(-1) ?? '';
  const historyIndex = segments.indexOf('history');
  if (historyIndex !== -1) {
    const category = segments[historyIndex + 1];
    return category === undefined || category === 'timeline' || category === 'report'
      ? canViewHistory(role, ownHistoryDepartments) : historicalAccess(role, ownHistoryDepartments).categories.some(item => item === category);
  }
  if (role === 'teacher' && segments.includes('students')) return false;
  if (SHARED_SEGMENTS.has(segment)) return true;
  if ((role === 'school_manager' || role === 'manager') && CHAIRPERSON_HIDDEN_DEPARTMENTS.has(segment)) return false;
  if (role === 'development_head' || role === 'development') {
    return segment === 'dashboard' || segment === 'development' || segment === 'reports' || segment === 'profile' || segment === 'notifications';
  }
  const own: Partial<Record<User['role'],string>> = {mezmur_head:'mezmur',mezmur:'mezmur',arts_head:'arts',communication_head:'communication',secretary:'secretary'};
  const workspace = role ? own[role] : undefined;
  if (!workspace) return true;
  return segment === workspace || segment === 'profile' || segment === 'notifications';
}
export function safeMaterialUrl(url: string): boolean { if (!url) return true; try { return new URL(url).protocol === 'https:'; } catch { return false; } }
export function messagePublished(record: Phase3Record, now: string): boolean {
  return record.status === 'published' || (record.status === 'scheduled' && Number.isFinite(Date.parse(`${record.date}T${record.startTime}`)) && Date.parse(`${record.date}T${record.startTime}`) <= Date.parse(now));
}
export function audienceIncludes(record: Phase3Record, user: User, students: Student[], holders: RoleHolder[], leadership: LeadershipScope = EMPTY_LEADERSHIP_SCOPE): boolean {
  if (user.tenantId && user.tenantId !== record.tenant_id) return false;
  const student = students.find(s=>s.id===user.studentId && (!s.tenantId || s.tenantId===record.tenant_id));
  switch(record.targetType) {
    case 'all': return true;
    case 'students': return user.role === 'student';
    case 'teachers': return user.role === 'teacher';
    case 'department': return (!!user.departmentId && record.targetIds.includes(user.departmentId)) || leadership.departmentIds.some(id=>record.targetIds.includes(id));
    case 'user': return record.targetIds.includes(user.id) || (!!user.studentId && record.targetIds.includes(user.studentId));
    case 'class': return (!!student && record.targetIds.includes(student.classId)) || (!!user.classIds?.some(id=>record.targetIds.includes(id)));
    case 'division': return !!student?.division_id && record.targetIds.includes(student.division_id);
    case 'responsibility': return !!user.studentId && holders.some(h=>h.studentId===user.studentId && h.tenant_id===record.tenant_id && isAssignmentActive(h, todayIso()));
  }
}
export function phase3AnnouncementInWorkspace(
  record: Phase3Record, user: User, students: Student[], holders: RoleHolder[], tenantId: string, now: string,
  leadership: LeadershipScope, workspace: 'standard' | 'student' | 'leadership', includeLeadershipInStudent = false,
): boolean {
  const visible = announcementRecords([record], user, students, holders, tenantId, now, leadership).length === 1;
  if (workspace === 'standard') return visible;
  if (workspace === 'student') {
    if (record.authorId === user.id) return false;
    if (includeLeadershipInStudent && ['department', 'responsibility'].includes(record.targetType)) return visible;
    if (!['all', 'students', 'user', 'class', 'division'].includes(record.targetType)) return false;
    return announcementRecords([record], user, students, [], tenantId, now, EMPTY_LEADERSHIP_SCOPE).length === 1;
  }
  if (record.authorId !== user.id && !['all', 'department', 'responsibility'].includes(record.targetType)) return false;
  return visible;
}

export function announcementRecords(records: Phase3Record[], user: User, students: Student[], holders: RoleHolder[], tenantId: string, now: string, leadership: LeadershipScope = EMPTY_LEADERSHIP_SCOPE): Phase3Record[] {
  return records.filter(record => record.tenant_id === tenantId && (record.kind === 'practice' || (record.kind === 'message' && messagePublished(record, now))) && (record.authorId === user.id || audienceIncludes(record, user, students, holders, leadership)));
}

export function phase3Error(record: Phase3Record, records: Phase3Record[], tenantId: string, user: User | undefined, students: Student[], users: User[], holders: RoleHolder[] = []): string | null {
  if (!user || !can(user.role,managePermission[moduleForKind(record.kind)])) return t.toast.noPermission;
  if (record.tenant_id !== tenantId || !record.title.trim() || !Number.isFinite(record.progress) || record.progress<0 || record.progress>100) return t.phase3.invalid;
  if (!safeMaterialUrl(record.url)) return t.phase3.unsafeUrl;
  if (record.attachmentKey && !record.attachmentKey.startsWith(`ssms-file:${encodeURIComponent(tenantId)}:`)) return t.phase3.invalid;
  const ids = new Set([...students.map(s=>s.id),...users.map(u=>u.id)]);
  if (record.ownerId && !ids.has(record.ownerId) || record.participantIds.some(id=>!ids.has(id))) return t.phase3.invalid;
  if ((record.kind==='song'||record.kind==='message'||record.kind==='minutes')&&!record.body.trim()) return t.phase3.invalid;
  if (['practice','rehearsal','meeting','program'].includes(record.kind) && (!/^\d{4}-\d{2}-\d{2}$/.test(record.date)||!record.location.trim())) return t.phase3.invalid;
  if (['practice','rehearsal','meeting'].includes(record.kind) && (!/^\d{2}:\d{2}$/.test(record.startTime)||!/^\d{2}:\d{2}$/.test(record.endTime)||record.startTime>=record.endTime)) return t.phase3.invalid;
  if (record.kind==='practice' && (record.targetType!=='class' || record.targetIds.length===0)) return t.phase3.invalid;
  if (record.kind==='media' && !record.url&&!record.attachmentKey) return t.phase3.invalid;
  if (record.kind==='card' && (!students.some(s=>s.id===record.memberId)||!record.issueDate)) return t.phase3.invalid;
  if (record.kind==='document' && record.memberId && !students.some(s=>s.id===record.memberId)) return t.phase3.invalid;
  if (record.linkedId) { const kind = record.kind==='minutes'?'meeting':record.kind==='rehearsal'?'program':'song'; if (!records.some(r=>r.id===record.linkedId&&r.tenant_id===tenantId&&r.kind===kind)) return t.phase3.invalid; }
  if (record.kind==='minutes'&&!record.linkedId) return t.phase3.invalid;
  if (record.actions.some(a=>!a.title.trim()||!a.ownerId||!ids.has(a.ownerId)||!a.deadline)) return t.phase3.invalid;
  if (record.kind==='message') {
    if (record.status==='scheduled' && (!record.date || !record.startTime || Date.parse(`${record.date}T${record.startTime}`)<=Date.now() || !Number.isFinite(Date.parse(`${record.date}T${record.startTime}`)))) return t.phase3.invalid;
    if (['class','division','department','user'].includes(record.targetType)&&!record.targetIds.length) return t.phase3.invalid;
    if (!['draft','published','scheduled'].includes(record.status)) return t.phase3.invalid;
  }
  void holders;
  return null;
}
export function nextDocumentVersion(previous: Phase3Record | undefined, record: Phase3Record): Phase3Record {
  if (!previous || record.kind!=='document') return record;
  return { ...record, version:previous.version+1, versions:[...previous.versions,{version:previous.version,body:previous.body,url:previous.url,attachmentKey:previous.attachmentKey,createdAt:previous.updatedAt,authorId:previous.authorId}] };
}
export function memberCardIdentity(record: Phase3Record, student: Student): { number: string; qr: string } {
  const number = `${student.code}-${record.id.slice(-8).toUpperCase()}`;
  return {number,qr:JSON.stringify({school:record.tenant_id,member:student.id,card:record.id,number})};
}
export function pendingMeetingActions(records: Phase3Record[]): number { return records.filter(r=>r.kind==='meeting'||r.kind==='minutes').flatMap(r=>r.actions).filter(a=>a.status!=='completed').length; }
