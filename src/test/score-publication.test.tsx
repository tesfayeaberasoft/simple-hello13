import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { rankClass, rankSubject } from '@/lib/rules/education';
import { prepareScoreResults, studentPublishedResults, type ScorePublication } from '@/lib/rules/score-publication';
import { StudentScoresButton } from '@/components/students/StudentScores';
import { useDb, migrateDbData } from '@/stores/db';
import { useAuth } from '@/stores/auth';
import { useTenant } from '@/stores/tenant';
import { submitOrQueue, useSyncQueue } from '@/lib/sync-queue';
import { t } from '@/i18n';
import * as seed from '@/data/mock';
import type { Assessment, Student, User } from '@/types/models';

const tenantId = 'school-baja', schoolSlug = 'baja';
const account = (id: string, role: User['role']): User => ({ id, role, username: id, fullName: id, email: '', phone: '', active: true, failedLogins: 0, createdAt: '2026-01-01', tenantId, schoolSlug });
const head = account('education', 'education_head');
const pupil = { ...account('pupil', 'student'), studentId: 's1' };
const base = seed.students[0];
if (!base) throw new Error('Missing fixture');
const student: Student = { ...base, id: 's1', classId: 'c1', level_id: 'a', tenantId, schoolSlug, status: 'active', enrollments: [{ classId: 'c1', academicYearId: 'year', status: 'enrolled' }] };
const scope = { classId: 'c1', academicYearId: 'year', levelId: 'a' };
const score = (id: string, studentId: string, subject: string, total: number): Assessment => ({ id, tenant_id: tenantId, classId: 'c1', academicYearId: 'year', studentId, level_id: 'a', subject, coursework: total * .4, exam: total * .6 });
const scores = [score('1', 's1', 'ግዕዝ', 90), score('2', 's1', 'ሥርዓት', 70), score('3', 's2', 'ግዕዝ', 80), score('4', 's2', 'ሥርዓት', 80)];
const draft = (): ScorePublication => {
  const results = prepareScoreResults(useDb.getState(), scope);
  if (!results) throw new Error('Incomplete fixture');
  return { ...scope, id: 'batch-1', tenant_id: tenantId, schoolSlug, publishedBy: head.id, publishedAt: '2026-11-30T18:00:00Z', results };
};
const signIn = (user: User) => useAuth.getState().setSession(user.id, 'test-session', schoolSlug);
beforeEach(() => {
  vi.restoreAllMocks(); localStorage.clear(); useAuth.getState().clear(); useSyncQueue.getState().reset();
  const school = useTenant.getState().getSchool(schoolSlug);
  if (!school) throw new Error('School fixture missing');
  useDb.getState().activateTenant(school);
  useDb.setState({ users: [head, pupil, account('teacher', 'teacher'), account('chair', 'school_manager')], students: [student, { ...student, id: 's2' }], classes: [{ id: 'c1', academicYearId: 'year', name: 'ክፍል', level: '', sublevels: [{ id: 'a', name: 'ሀ' }, { id: 'b', name: 'ለ' }], teacherIds: [], room: '', schedule: '', color: 'brand' }], academicYears: [{ id: 'year', name: 'ዘመን', status: 'active', startDate: '2026-01-01', endDate: '2027-01-01' }], lessonSchedules: [], assessments: scores, scorePublications: [] });
  signIn(head);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('multi-subject results', () => {
  it('keeps subject scores at 100 and adds an average with shared ranks', () => {
    expect(rankSubject(scores, 'c1', 'year', 'ግዕዝ', 'a')).toMatchObject([{ studentId: 's1', score: 90, rank: 1 }, { studentId: 's2', score: 80, rank: 2 }]);
    expect(rankClass(scores, 'c1', 'year', 'a')).toMatchObject([{ average: 80, subjects: 2, rank: 1 }, { average: 80, subjects: 2, rank: 1 }]);
  });
  it('ranks a single subject on its 100-point score', () => {
    expect(rankClass([scores[0]].filter((a): a is Assessment => !!a), 'c1', 'year')[0]).toMatchObject({ average: 90, subjects: 1, rank: 1 });
  });
  it('counts distinct subjects rather than duplicated historical rows', () => {
    const first = scores[0]; if (!first) throw new Error('Missing score');
    expect(rankClass([...scores, { ...first, id: 'duplicate' }], 'c1', 'year')[0]).toMatchObject({ average: 80, subjects: 2 });
  });
});

describe('verified batch publication', () => {
  it('blocks incomplete, invalid and empty class results', () => {
    const db = useDb.getState();
    expect(prepareScoreResults({ ...db, assessments: scores.slice(0, 3) }, scope)).toBeNull();
    expect(prepareScoreResults({ ...db, assessments: [] }, scope)).toBeNull();
    expect(prepareScoreResults({ ...db, assessments: scores.map(a => ({ ...a, exam: 61 })) }, scope)).toBeNull();
  });
  it('requires missing scheduled subjects before sending', () => {
    expect(prepareScoreResults({ ...useDb.getState(), lessonSchedules: [{ id: 'lesson', tenant_id: tenantId, classId: 'c1', academicYearId: 'year', teacherId: 'teacher', subject: 'ሌላ', day: 'sun', start: '08:00', end: '09:00', room: '' }] }, scope)).toBeNull();
  });
  it('allows only the active education head and rejects mismatched tenant/slug', () => {
    const batch = draft();
    for (const actor of [pupil, account('teacher', 'teacher'), account('chair', 'school_manager')]) { signIn(actor); expect(useDb.getState().publishScores(batch).ok).toBe(false); }
    signIn(head);
    expect(useDb.getState().publishScores({ ...batch, tenant_id: 'other' }).ok).toBe(false);
    expect(useDb.getState().publishScores({ ...batch, schoolSlug: 'other' }).ok).toBe(false);
    useAuth.setState({ tenantSlug: 'other' });
    expect(useDb.getState().publishScores(batch).ok).toBe(false);
  });
  it('publishes all rows atomically, persists, and leaves later draft edits private', async () => {
    const batch = draft();
    expect((await submitOrQueue({ kind: 'score_publish', data: batch }, 'results')).ok).toBe(true);
    expect(useDb.getState().scorePublications[0]?.results).toHaveLength(2);
    const stored = Object.keys(localStorage).map(key => localStorage.getItem(key)).find(value => value?.includes('batch-1'));
    expect(stored).toBeTruthy();
    useDb.setState({ assessments: scores.map(a => ({ ...a, coursework: 40, exam: 60 })) });
    const visible = studentPublishedResults(useDb.getState().scorePublications, pupil, student, tenantId, schoolSlug, 'year');
    expect(visible?.result).toMatchObject({ average: 80, rank: 1 });
    expect(visible?.result.subjects.map(s => s.score)).toEqual([90, 70]);
  });
  it('queues offline once and replays without duplicate batches', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await submitOrQueue({ kind: 'score_publish', data: draft() }, 'results')).toEqual({ ok: true, queued: true });
    expect(useSyncQueue.getState().items[0]).toMatchObject({ tenant_id: tenantId, school_slug: schoolSlug, user_id: head.id });
    expect(useDb.getState().scorePublications).toHaveLength(1);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 1, failed: 0 });
    expect(useDb.getState().scorePublications).toHaveLength(1);
  });
  it('preserves existing marks and starts old records with no published results', () => {
    const migrated = migrateDbData({ ...useDb.getState(), scorePublications: undefined }, 10, schoolSlug);
    expect(migrated.scorePublications).toEqual([]);
    expect(migrated.assessments).toEqual(scores);
  });
  it('enforces class, year, level and school isolation on published views', () => {
    const batch = draft();
    for (const changed of [{ ...batch, classId: 'other' }, { ...batch, academicYearId: 'old' }, { ...batch, levelId: 'b' }, { ...batch, tenant_id: 'other' }, { ...batch, schoolSlug: 'other' }]) expect(studentPublishedResults([changed], pupil, student, tenantId, schoolSlug, 'year')).toBeNull();
    expect(studentPublishedResults([batch], { ...pupil, studentId: 'other' }, student, tenantId, schoolSlug, 'year')).toBeNull();
  });
  it('opens only sent personal scores from the student dashboard button', () => {
    expect(useDb.getState().publishScores(draft()).ok).toBe(true); signIn(pupil);
    render(<StudentScoresButton className="student-hero-action" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: t.phase2.education.viewScores })).toHaveClass('student-hero-action');
    fireEvent.click(screen.getByRole('button', { name: t.phase2.education.viewScores }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getAllByText('90').length).toBeGreaterThan(0);
    expect(dialog.getAllByText('70').length).toBeGreaterThan(0);
    expect(dialog.getAllByText('80').length).toBeGreaterThan(0);
  });
  it('does not expose unsent scores inside the modal', () => {
    signIn(pupil); render(<StudentScoresButton />);
    fireEvent.click(screen.getByRole('button', { name: t.phase2.education.viewScores }));
    expect(within(screen.getByRole('dialog')).queryByText('90')).toBeNull();
  });
});
