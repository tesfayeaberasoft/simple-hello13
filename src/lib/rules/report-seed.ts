import type { DbData } from '@/stores/db';
import { DEMO_TODAY } from '@/data/mock';
import { emptyRecord } from './phase3';
import { attendanceSource } from './attendance';
import { isDemoTenant } from './tenant-data';
import { t } from '@/i18n';

/** Add missing demo-only report sources; never replace records, credentials or financial values. */
export function completeReportSamples(data: DbData, tenantId: string, slug: string): void {
  if (!isDemoTenant(slug)) return;
  const owner = data.users.find(u => u.active);
  const member = data.students.find(s => s.status === 'active');
  const session = data.attendanceSessions.find(s => attendanceSource(s) === 'teacher');
  if (session && !data.attendanceSessions.some(s => attendanceSource(s) === 'membership')) {
    data.attendanceSessions = [...data.attendanceSessions, {
      ...session, id: `${tenantId}-report-membership`, source: 'membership', classId: 'membership:all',
      date: DEMO_TODAY, createdAt: `${DEMO_TODAY}T09:00:00Z`, recordedBy: owner?.id ?? session.recordedBy,
      records: data.students.filter(s => s.status === 'active').map(s => ({ studentId: s.id, status: 'present', source: 'membership' })),
    }];
  }
  for (const kind of ['media', 'card'] as const) {
    if (data.phase3Records.some(r => r.kind === kind) || (kind === 'card' && !member)) continue;
    data.phase3Records = [...data.phase3Records, {
      ...emptyRecord(kind, tenantId, `${tenantId}-report-${kind}`, owner),
      title: kind === 'card' ? member?.fullName ?? t.reports.kinds.card : t.reports.kinds.media,
      memberId: kind === 'card' ? member?.id ?? '' : '',
      date: DEMO_TODAY, issueDate: DEMO_TODAY, createdAt: `${DEMO_TODAY}T09:00:00Z`, updatedAt: `${DEMO_TODAY}T09:00:00Z`,
    }];
  }
}

/** Fill empty lists only. The caller supplies a tenant-owned seed, not another school's live data. */
export function restoreReportSamples(current: DbData, samples: DbData, slug: string): Partial<DbData> {
  if (!isDemoTenant(slug)) return {};
  const patch: Partial<DbData> = {};
  const keys = ['students', 'attendanceSessions', 'academicYears', 'classes', 'teachers', 'assessments', 'accounts', 'transactions', 'assets', 'assetIssues', 'assetMaintenance', 'devProjects', 'progressReports'] as const;
  for (const key of keys) {
    if (current[key].length === 0) Object.assign(patch, { [key]: samples[key] });
  }
  // Existing kinds (even edited sample records) are never replaced.
  const missing = samples.phase3Records.filter(r => !current.phase3Records.some(existing => existing.kind === r.kind || existing.id === r.id));
  if (missing.length) patch.phase3Records = [...current.phase3Records, ...missing];
  if (current.attendanceSessions.length && !current.attendanceSessions.some(s => attendanceSource(s) === 'membership')) {
    patch.attendanceSessions = [...current.attendanceSessions, ...samples.attendanceSessions.filter(s => attendanceSource(s) === 'membership' && !current.attendanceSessions.some(existing => existing.id === s.id))];
  }
  return patch;
}