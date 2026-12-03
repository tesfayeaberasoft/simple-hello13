import type { Assessment, LessonSchedule, SchoolClass, Student, User } from '@/types/models';
import { finalScore, rankClass, rankSubject, scoredSubjects, validScore } from './education';
import { inLevel } from './classes';

export interface PublishedResult {
  studentId: string;
  subjects: { subject: string; score: number; rank: number }[];
  average: number;
  rank: number;
}
export interface ScorePublication {
  id: string; tenant_id: string; schoolSlug: string; classId: string;
  academicYearId: string; levelId?: string; publishedBy: string; publishedAt: string;
  results: PublishedResult[];
}
export interface PublicationSource {
  tenantId: string | null; tenantSlug: string | null;
  assessments: readonly Assessment[]; students: readonly Student[];
  classes: readonly SchoolClass[]; lessonSchedules: readonly LessonSchedule[];
}
export interface ScoreScope { classId: string; academicYearId: string; levelId?: string }

/** A complete, immutable batch; pending teacher edits never alter sent results. */
export function prepareScoreResults(source: PublicationSource, scope: ScoreScope): PublishedResult[] | null {
  const { tenantId, tenantSlug } = source;
  if (!tenantId || !tenantSlug) return null;
  const cls = source.classes.find(c => c.id === scope.classId && c.academicYearId === scope.academicYearId);
  if (!cls || (scope.levelId && !cls.sublevels?.some(l => l.id === scope.levelId))) return null;
  const roster = source.students.filter(s => s.tenantId === tenantId && s.status === 'active' && inLevel(s.level_id, scope.levelId) && s.enrollments.some(e => e.classId === scope.classId && e.academicYearId === scope.academicYearId && e.status === 'enrolled'));
  if (!roster.length) return null;
  const ids = new Set(roster.map(s => s.id));
  const scores = source.assessments.filter(a => a.tenant_id === tenantId && ids.has(a.studentId) && a.classId === scope.classId && a.academicYearId === scope.academicYearId && inLevel(a.level_id, scope.levelId));
  const recorded = scoredSubjects(scores, scope.classId, scope.academicYearId, scope.levelId);
  if (!recorded.length || scores.some(a => !validScore(a))) return null;
  for (const student of roster) {
    const scheduled = source.lessonSchedules.filter(l => l.tenant_id === tenantId && l.classId === scope.classId && l.academicYearId === scope.academicYearId && (!l.level_id || l.level_id === student.level_id)).map(l => l.subject.trim()).filter(Boolean);
    const expected = [...new Set(scheduled.length ? scheduled : recorded)];
    if (expected.some(subject => !scores.some(a => a.studentId === student.id && a.subject.trim() === subject))) return null;
  }
  return rankClass(scores, scope.classId, scope.academicYearId, scope.levelId).map(r => ({
    studentId: r.studentId, average: r.average, rank: r.rank,
    subjects: scores.filter(a => a.studentId === r.studentId).map(a => ({ subject: a.subject.trim(), score: finalScore(a), rank: rankSubject(scores, scope.classId, scope.academicYearId, a.subject, scope.levelId).find(x => x.studentId === r.studentId)?.rank ?? 0 })),
  }));
}

/** Only own results from this school/class/year are returned, never peer records or drafts. */
export function studentPublishedResults(publications: readonly ScorePublication[], user: User | undefined, student: Student | undefined, tenantId: string | null, schoolSlug: string | null, yearId: string | undefined): { publication: ScorePublication; result: PublishedResult } | null {
  if (!user?.active || user.role !== 'student' || !student || user.studentId !== student.id || !tenantId || !schoolSlug || user.tenantId !== tenantId || student.tenantId !== tenantId || user.schoolSlug && user.schoolSlug !== schoolSlug) return null;
  const publication = [...publications].filter(p => p.tenant_id === tenantId && p.schoolSlug === schoolSlug && p.classId === student.classId && p.academicYearId === yearId && (!p.levelId || p.levelId === student.level_id) && p.results.some(r => r.studentId === student.id)).sort((a,b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const result = publication?.results.find(r => r.studentId === student.id);
  return publication && result ? { publication, result } : null;
}