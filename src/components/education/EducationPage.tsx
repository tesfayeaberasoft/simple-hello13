import { useAuth } from "@/stores/auth";
import { hasTeachingResponsibility } from "@/lib/rules/teacher-registration";
import { DepartmentReportAction } from '@/components/reports/DepartmentReportAction';
import { prepareScoreResults, type ScorePublication } from '@/lib/rules/score-publication';
import { Dialog, SafeDialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, safeDialog } from '@/components/common/AdaptiveDialog';
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Ban, CalendarClock, GraduationCap, KeyRound, NotebookPen, Plus, Trash2, UserRound } from "lucide-react";
import { useDb } from "@/stores/db";
import { useCan, useCurrentUser } from "@/hooks/use-session";
import { TeacherWorkspace } from "@/components/education/TeacherWorkspace";
import { submitOrQueue } from "@/lib/sync-queue";
import { PageHeader } from "@/components/common/PageHeader";
import { OperationalPeriodNotice } from "@/components/common/OperationalPeriodNotice";
import { StatCard } from "@/components/common/StatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { RequirePerm } from "@/components/common/RequirePerm";
import { Fab } from "@/components/common/Fab";
import { Field } from "@/components/common/Field";
import { DateField } from "@/components/common/DateField";
import { LevelPick } from "@/components/common/LevelPick";
import { cleanLevel, levelsOf } from "@/lib/rules/classes";
import { Button } from "@/components/ui/button";
import { Editor, Pick, Records, TabPills, Text, selectClass } from "@/components/finance/ModuleUi";
import { canAssignTeachers, findScheduleConflict, rankClass, rankSubject, scoredSubjects, teacherAttendanceSummary, type ScheduleError } from "@/lib/rules/education";
import type { Gender, TeacherSessionStatus, TeacherStatus, Weekday } from "@/types/models";
import { t } from "@/i18n";
import { useUrlTab } from "@/hooks/use-url-tab";
import { BackToDashboard, OverviewCard, QuickActions, SectionLinks } from "@/components/dept/DeptUi";
import { ClipboardCheck } from "lucide-react";
import { ConfirmButton } from "@/components/common/ConfirmButton";
import { CopyUsername } from "@/components/students/StudentProfile";

const e = t.phase2.education;
const c = t.phase2.common;
const TABS = ["dashboard", "teachers", "timetable", "attendance", "scores"] as const;
const de = t.phase2.deptNav.education;
type Tab = (typeof TABS)[number];
const DAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const SESSION: TeacherSessionStatus[] = ["completed", "absent", "late"];
const today = () => new Date().toISOString().slice(0, 10);

type TeacherDraft = { id?: string; source?: "student" | "external"; studentId?: string; query?: string; username?: string; fullName: string; phone: string; gender: Gender; status: TeacherStatus; classIds: string[]; levelKeys?: string[]; joinDate: string };
type LessonDraft = { id?: string; classId: string; level_id?: string | undefined; teacherId: string; subject: string; day: Weekday; start: string; end: string; room: string };

export function EducationPage() {
  const user = useCurrentUser();
  const teachers = useDb((s) => s.teachers);
  const tenantId = useDb((s) => s.tenantId);
  const slug = useAuth((s) => s.tenantSlug);
  if (user?.role === "teacher") return <TeacherWorkspace />;
  if (user?.role === "student" && hasTeachingResponsibility(user, teachers, tenantId, slug)) return <TeacherWorkspace studentTeacher />;
  return <RequirePerm perm="education.view"><DepartmentReportAction department="education" /><Education /></RequirePerm>;
}

function Education() {
  const teachers = useDb((s) => s.teachers);
  const lessons = useDb((s) => s.lessonSchedules);
  const records = useDb((s) => s.teacherAttendance);
  const assessments = useDb((s) => s.assessments);
  const classes = useDb((s) => s.classes);
  const years = useDb((s) => s.academicYears);
  const students = useDb((s) => s.students);
  const tenantId = useDb((s) => s.tenantId);
  const manage = useCan("education.manage");
  const user = useCurrentUser();
  const assign = canAssignTeachers(user?.role);
  const activeYear = years.find((y) => y.status === "active") ?? years[0];
  const yearClasses = classes.filter((x) => !activeYear || x.academicYearId === activeYear.id);
  const [tab, setTab] = useUrlTab(TABS, "dashboard");
  const [day, setDay] = useState<Weekday>("sun");
  const [classId, setClassId] = useState(yearClasses[0]?.id ?? "");
  const [levelId, setLevelId] = useState<string | undefined>(undefined);
  const [teacherEdit, setTeacherEdit] = useState<TeacherDraft | null>(null);
  const [lessonEdit, setLessonEdit] = useState<LessonDraft | null>(null);
  const [attEdit, setAttEdit] = useState<{ teacherId: string; date: string; status: TeacherSessionStatus } | null>(null);
  const [lessonBusy, setLessonBusy] = useState(false);
  const [publication, setPublication] = useState<ScorePublication | null>(null);
  const [publishBusy, setPublishBusy] = useState(false);
  const [teacherCredentials, setTeacherCredentials] = useState<{ fullName: string; username: string; password: string } | null>(null);

  const tName = (id: string) => teachers.find((x) => x.id === id)?.fullName ?? "—";
  const cName = (id: string) => classes.find((x) => x.id === id)?.name ?? "—";
  const clName = (id: string, lv?: string) => { const n = levelsOf(classes, id).find((x) => x.id === lv)?.name; return n ? `${cName(id)} — ${n}` : cName(id); };
  const users = useDb((s) => s.users);
  const candidates = useMemo(() => {
    if (!teacherEdit || teacherEdit.id || teacherEdit.source !== "student") return [];
    const q = (teacherEdit.query ?? "").trim().toLowerCase();
    return students.filter((st) => st.status === "active" && users.some((u) => u.studentId === st.id && u.role === "student") && !teachers.some((tc) => tc.studentId === st.id)
      && (!q || st.fullName.toLowerCase().includes(q) || st.code.toLowerCase().includes(q))).slice(0, 20);
  }, [teacherEdit, students, users, teachers]);
  const sName = (id: string) => students.find((x) => x.id === id)?.fullName ?? "—";
  const summaries = useMemo(() => teachers.map((tc) => ({ tc, sum: teacherAttendanceSummary(records, tc.id) })), [teachers, records]);
  const subjectOptions = useMemo(() => (activeYear && classId ? scoredSubjects(assessments, classId, activeYear.id, levelId) : []), [assessments, classId, activeYear, levelId]);
  const [subjectSel, setSubjectSel] = useState("");
  const rankSubjectName = subjectOptions.includes(subjectSel) ? subjectSel : subjectOptions[0] ?? "";
  const ranked = useMemo(() => (activeYear && classId && rankSubjectName ? rankSubject(assessments, classId, activeYear.id, rankSubjectName, levelId) : []), [assessments, classId, activeYear, levelId, rankSubjectName]);
  const averages = useMemo(() => activeYear ? rankClass(assessments.filter(a => a.tenant_id === tenantId), classId, activeYear.id, levelId) : [], [assessments, tenantId, classId, activeYear, levelId]);
  const multiSubject = averages.some(r => r.subjects > 1);
  const startPublish = () => {
    const db = useDb.getState();
    if (!activeYear || !user || user.role !== 'education_head' || !db.tenantId || !db.tenantSlug) return;
    const scope = { classId, academicYearId: activeYear.id, ...(levelId ? { levelId } : {}) };
    const results = prepareScoreResults(db, scope);
    if (!results) { toast.error(e.publishIncomplete); return; }
    setPublication({ ...scope, id: crypto.randomUUID(), tenant_id: db.tenantId, schoolSlug: db.tenantSlug, publishedBy: user.id, publishedAt: new Date().toISOString(), results });
  };
  const sendScores = async () => {
    if (!publication || publishBusy) return;
    setPublishBusy(true);
    try {
      const result = await submitOrQueue({ kind: 'score_publish', data: publication }, e.publishScores);
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(result.queued ? e.queued : e.published); setPublication(null);
    } catch { toast.error(t.students.failed); } finally { setPublishBusy(false); }
  };
  const scoredCount = new Set(assessments.filter((a) => a.academicYearId === activeYear?.id).map((a) => a.studentId)).size;

  const clash: { error: ScheduleError; withText?: string } | null = useMemo(() => {
    if (!lessonEdit || !activeYear || !lessonEdit.teacherId) return null;
    const r = findScheduleConflict({ ...lessonEdit, tenant_id: tenantId ?? "", academicYearId: activeYear.id }, lessons);
    if (!r) return null;
    return { error: r.error, ...(r.with ? { withText: `${r.with.subject} · ${clName(r.with.classId, r.with.level_id)} · ${r.with.start}–${r.with.end}` } : {}) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonEdit, lessons, activeYear, tenantId]);

  const saveTeacher = () => {
    if (!teacherEdit) return;
    const { source, query: _q, studentId, username, ...rest } = teacherEdit;
    if (source === "student" && !studentId) { toast.error(e.registrationErrors.invalid); return; }
    const res = useDb.getState().saveTeacher({ ...rest, ...(source === "student" && studentId ? { studentId } : {}) }, source !== "student" ? { username: username ?? "" } : undefined);
    if (!res.ok) { toast.error(res.error); return; }
    if (!teacherEdit.id && source !== "student" && !res.value.studentId && res.value.userId) {
      const account = useDb.getState().users.find((candidate) => candidate.id === res.value.userId);
      if (account?.password) setTeacherCredentials({ fullName: account.fullName, username: account.username, password: account.password });
    }
    toast.success(e.saved); setTeacherEdit(null);
  };
  const resetExternalTeacher = () => {
    if (!teacherEdit?.id || teacherEdit.source === "student") return;
    const current = teachers.find((teacher) => teacher.id === teacherEdit.id);
    if (!current?.userId) { toast.error(t.errors.notFound); return; }
    const password = useDb.getState().resetPassword(current.userId);
    if (!password) { toast.error(t.toast.noPermission); return; }
    const account = useDb.getState().users.find((candidate) => candidate.id === current.userId);
    setTeacherEdit(null);
    setTeacherCredentials({ fullName: current.fullName, username: account?.username ?? "", password });
  };
  const toggleTeacherAppointment = () => {
    if (!teacherEdit?.id) return;
    const current = teachers.find((teacher) => teacher.id === teacherEdit.id);
    if (!current) { toast.error(t.errors.notFound); return; }
    const status: TeacherStatus = current.status === "active" ? "inactive" : "active";
    const result = useDb.getState().saveTeacher({ ...current, status });
    if (!result.ok) { toast.error(result.error); return; }
    setTeacherEdit({ ...teacherEdit, status });
    toast.success(status === "active" ? e.appointmentRestored : e.appointmentEnded);
  };
  const saveLesson = async () => {
    if (!lessonEdit || !activeYear || lessonBusy) return;
    if (!lessonEdit.classId || !lessonEdit.teacherId || !lessonEdit.subject.trim()) { toast.error(t.validation.required); return; }
    const cls = classes.find((x) => x.id === lessonEdit.classId);
    const { level_id: rawLevel, ...lessonRest } = lessonEdit;
    const level = cleanLevel(classes, lessonEdit.classId, rawLevel);
    setLessonBusy(true);
    try {
      const res = await submitOrQueue({ kind: "schedule_save", data: { ...lessonRest, academicYearId: activeYear.id, ...(cls?.division_id ? { division_id: cls.division_id } : {}), ...(level ? { level_id: level } : {}) } }, `${lessonEdit.subject} — ${clName(lessonEdit.classId, level)}`);
      if (!res.ok) { toast.error(e.errors[res.error as ScheduleError] ?? res.error); return; }
      toast.success(res.queued ? e.queued : e.saved); setLessonEdit(null);
    } catch { toast.error(t.students.failed); } finally { setLessonBusy(false); }
  };
  const saveAtt = () => {
    if (!attEdit) return;
    const res = useDb.getState().recordTeacherAttendance(attEdit);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(e.saved); setAttEdit(null);
  };
  const create: Record<"teachers" | "timetable" | "attendance", { label: string; run: () => void }> = {
    teachers: { label: e.addTeacher, run: () => setTeacherEdit({ source: "student", query: "", fullName: "", phone: "", gender: "M", status: "active", classIds: [], joinDate: today() }) },
    timetable: { label: e.addLesson, run: () => setLessonEdit({ classId: yearClasses[0]?.id ?? "", teacherId: "", subject: "", day, start: "08:00", end: "09:00", room: "" }) },
    attendance: { label: e.record, run: () => setAttEdit({ teacherId: teachers[0]?.id ?? "", date: today(), status: "completed" }) },
  };

  const action = tab === "teachers" || tab === "timetable" || tab === "attendance" ? create[tab] : undefined;
  const todayDay = DAYS[new Date().getDay()] ?? "sun";
  const todayLessons = lessons.filter((l) => l.day === todayDay && l.academicYearId === activeYear?.id).sort((a, b) => a.start.localeCompare(b.start));
  const flagged = summaries.filter((x) => x.sum.flagged);

  return (
    <div className="pb-24 md:pb-6">
      {tab !== "dashboard" && <BackToDashboard to="/education" />}
      <PageHeader title={tab === "dashboard" ? de.home : de[tab]} description={tab === "dashboard" ? e.description : e.views[tab]} icon={NotebookPen} actions={manage && action && (tab === "attendance" || assign) ? <Button className="tap hidden min-h-11 md:inline-flex" onClick={action?.run}><Plus className="h-4 w-4" />{action?.label}</Button> : undefined} />
      <OperationalPeriodNotice />

      {tab === "dashboard" && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={e.activeTeachers} value={`${teachers.filter((x) => x.status === "active").length} / ${teachers.length}`} icon={UserRound} />
            <StatCard label={e.lessons} value={lessons.filter((l) => l.academicYearId === activeYear?.id).length} icon={CalendarClock} />
            <StatCard label={e.flaggedTeachers} value={flagged.length} icon={AlertTriangle} />
            <StatCard label={e.scored} value={scoredCount} icon={GraduationCap} />
          </div>
          {manage && <QuickActions actions={[
            ...(assign ? [{ label: e.quick.teacher, icon: UserRound, run: create.teachers.run },
            { label: e.quick.lesson, icon: CalendarClock, run: create.timetable.run }] : []),
            { label: e.quick.attendance, icon: ClipboardCheck, run: create.attendance.run },
          ]} />}
          <div className="mb-5 grid gap-3 lg:grid-cols-2">
            <OverviewCard title={e.todayLessons}>
              {todayLessons.length === 0 ? <p className="text-sm text-muted-foreground">{e.noToday}</p> : (
                <ul className="space-y-2">{todayLessons.slice(0, 5).map((l) => (
                  <li key={l.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm"><span className="font-semibold text-navy">{l.start}–{l.end}</span><span className="min-w-0 truncate">{l.subject} · {cName(l.classId)} · {tName(l.teacherId)}</span></li>
                ))}</ul>
              )}
            </OverviewCard>
            <OverviewCard title={e.flaggedList}>
              {flagged.length === 0 ? <p className="text-sm text-muted-foreground">{e.noFlagged}</p> : (
                <ul className="space-y-2">{flagged.slice(0, 5).map(({ tc, sum }) => (
                  <li key={tc.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"><span className="min-w-0 truncate">{tc.fullName}</span><StatusBadge label={`${e.absent}: ${sum.absent}`} tone="danger" /></li>
                ))}</ul>
              )}
            </OverviewCard>
          </div>
          <SectionLinks to="/education" items={[
            { tab: "teachers", label: de.teachers, hint: e.views.teachers, icon: UserRound },
            { tab: "timetable", label: de.timetable, hint: e.views.timetable, icon: CalendarClock },
            { tab: "attendance", label: de.attendance, hint: e.views.attendance, icon: ClipboardCheck },
            { tab: "scores", label: de.scores, hint: e.views.scores, icon: GraduationCap },
          ]} />
        </>
      )}

      {tab === "teachers" && (
        <Records headers={[e.name, e.code, e.classes, e.status]} emptyTitle={e.noTeachers}
          rows={teachers.map((tc) => ({
            id: tc.id,
            ...(assign ? { onOpen: () => setTeacherEdit({ id: tc.id, source: tc.studentId ? "student" : "external", ...(tc.studentId ? { studentId: tc.studentId } : { username: users.find(account => account.id === tc.userId)?.username ?? "" }), fullName: tc.fullName, phone: tc.phone, gender: tc.gender, status: tc.status, classIds: tc.classIds, ...(tc.levelKeys ? { levelKeys: tc.levelKeys } : {}), joinDate: tc.joinDate }) } : {}),
            cells: [tc.fullName, tc.code, tc.classIds.map(cName).join("፣ ") || "—", <StatusBadge label={e.statuses[tc.status]} tone={tc.status === "active" ? "success" : "muted"} />],
          }))} />
      )}

      {tab === "timetable" && (
        <>
          <p className="mb-3 rounded-xl bg-accent p-3 text-sm text-navy">{e.clashRule}</p>
          <div className="mb-3"><TabPills tabs={DAYS} value={day} onChange={setDay} label={e.day} labels={e.days} /></div>
          <Records headers={[e.start, e.subject, e.class, e.teacher, e.room]} emptyTitle={e.noLessons} list={[0, 1, 2, 3]}
            rows={lessons.filter((l) => l.day === day && l.academicYearId === activeYear?.id).sort((a, b) => a.start.localeCompare(b.start)).map((l) => ({
              id: l.id,
              ...(assign ? { onOpen: () => setLessonEdit({ id: l.id, classId: l.classId, ...(l.level_id ? { level_id: l.level_id } : {}), teacherId: l.teacherId, subject: l.subject, day: l.day, start: l.start, end: l.end, room: l.room }) } : {}),
              cells: [`${l.start}–${l.end}`, l.subject, clName(l.classId, l.level_id), tName(l.teacherId), l.room || "—"],
            }))} />
        </>
      )}

      {tab === "attendance" && (
        <Records headers={[e.teacher, e.completed, e.absent, e.status]} emptyTitle={e.noTeachers}
          rows={summaries.map(({ tc, sum }) => ({
            id: tc.id,
            ...(manage ? { onOpen: () => setAttEdit({ teacherId: tc.id, date: today(), status: "completed" }) } : {}),
            cells: [tc.fullName, `${sum.completed} / ${sum.total}`, `${sum.absent} · ${e.late}: ${sum.late}`, <StatusBadge label={sum.flagged ? e.flagged : e.ok} tone={sum.flagged ? "danger" : "success"} />],
          }))} />
      )}

      {tab === "scores" && (
        <>
          <p className="mb-3 rounded-xl bg-accent p-3 text-sm text-navy">{e.scoreRule}</p>
          <div className="mb-3 grid max-w-3xl gap-3 sm:grid-cols-3"><Field label={e.selectClass}><select aria-label={e.selectClass} className={selectClass} value={classId} onChange={(ev) => { setClassId(ev.target.value); setLevelId(undefined); }}>{yearClasses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><LevelPick classes={classes} classId={classId} value={levelId} onChange={setLevelId} /><Field label={e.rankSubject}><select aria-label={e.rankSubject} className={selectClass} value={rankSubjectName} onChange={(ev) => setSubjectSel(ev.target.value)}>{subjectOptions.map((x) => <option key={x} value={x}>{x}</option>)}</select></Field></div>
          <p className="mb-3 text-sm text-muted-foreground">{e.rankRule}</p>
          {user?.role === 'education_head' && <div className="mb-4"><Button className="tap" onClick={startPublish} disabled={!ranked.length || publishBusy}>{e.publishScores}</Button></div>}
          <Records headers={[e.rank, e.student, e.score100, e.level, ...(multiSubject ? [e.average, e.averageRank] : [])]} emptyTitle={e.noScores}
            rows={ranked.map((r) => { const overall = averages.find(a => a.studentId === r.studentId); return { id: r.studentId, cells: [String(r.rank), sName(r.studentId), String(r.score), e.levels[r.level], ...(multiSubject ? [overall && overall.subjects > 1 ? String(overall.average) : '—', overall && overall.subjects > 1 ? String(overall.rank) : '—'] : [])] }; })} />
        </>
      )}

      <Dialog open={!!publication} onOpenChange={open => { if (!open && !publishBusy) setPublication(null); }}>
        {publication && <SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{e.publishConfirm}</DialogTitle><DialogDescription>{e.publishHint}</DialogDescription></DialogHeader><DialogBody className="space-y-4"><p className="break-words font-semibold">{clName(publication.classId, publication.levelId)} · {activeYear?.name}</p><Records headers={[e.student, e.subjects, e.average, e.rank]} emptyTitle={e.noScores} rows={publication.results.map(r => ({ id: r.studentId, cells: [sName(r.studentId), String(r.subjects.length), String(r.average), String(r.rank)] }))} /></DialogBody><DialogFooter className={safeDialog.footer}><Button variant="outline" disabled={publishBusy} onClick={() => setPublication(null)}>{c.cancel}</Button><Button disabled={publishBusy} onClick={sendScores}>{e.publishScores}</Button></DialogFooter></SafeDialogContent>}
      </Dialog>
      {manage && action && (tab === "attendance" || assign) && <Fab label={action.label} onClick={action.run} />}

      {teacherEdit && assign && (
        <Editor title={teacherEdit.id ? e.editTeacher : e.addTeacher} close={() => setTeacherEdit(null)} submit={saveTeacher} busy={false}>
          {!teacherEdit.id && (
            <Field label={e.registrationSource}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(["student", "external"] as const).map((src) => (
                  <button key={src} type="button" aria-pressed={teacherEdit.source === src} onClick={() => { const { studentId: _s, ...base } = teacherEdit; setTeacherEdit({ ...base, source: src, fullName: "", phone: "", query: "" }); }}
                    className={`tap min-w-0 rounded-lg border px-3 py-2 text-left text-sm break-words ${teacherEdit.source === src ? "border-primary bg-primary/10 font-semibold" : "border-input"}`}>
                    {src === "student" ? e.existingStudent : e.externalTeacher}
                  </button>
                ))}
              </div>
            </Field>
          )}
          {!teacherEdit.id && teacherEdit.source === "student" ? (
            <div className="space-y-2">
              <Text label={e.searchStudent} value={teacherEdit.query ?? ""} onChange={(v) => setTeacherEdit({ ...teacherEdit, query: v })} />
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-1">
                {candidates.length === 0 ? <p className="p-2 text-sm text-muted-foreground">{e.noStudentMatch}</p> : candidates.map((st) => (
                  <button key={st.id} type="button" aria-pressed={teacherEdit.studentId === st.id} onClick={() => setTeacherEdit({ ...teacherEdit, studentId: st.id, fullName: st.fullName, phone: st.phone, gender: st.gender })}
                    className={`tap block w-full min-w-0 rounded-md px-3 py-2 text-left text-sm break-words ${teacherEdit.studentId === st.id ? "bg-primary/10 font-semibold" : "hover:bg-muted"}`}>
                    {st.fullName} <span className="text-muted-foreground">· {st.code}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : teacherEdit.source === "student" ? (
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="break-words font-semibold text-navy">{teacherEdit.fullName}</p>
              <p className="mt-1 text-sm text-muted-foreground">{e.studentProfileProtected}</p>
            </div>
          ) : (
            <Text label={e.name} value={teacherEdit.fullName} onChange={(v) => setTeacherEdit({ ...teacherEdit, fullName: v })} required />
          )}
          {teacherEdit.source === "external" && <Text label={e.usernameOptional} value={teacherEdit.username ?? ""} onChange={(v) => setTeacherEdit({ ...teacherEdit, username: v.replace(/\s+/g, "") })} />}
          {!teacherEdit.id && teacherEdit.source === "external" && <p className="text-xs text-muted-foreground">{e.autoCredentials}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            {teacherEdit.source !== "student" && <>
              <Text label={e.phone} type="tel" value={teacherEdit.phone} onChange={(v) => setTeacherEdit({ ...teacherEdit, phone: v })} />
              <Field label={e.gender}><select aria-label={e.gender} className={selectClass} value={teacherEdit.gender} onChange={(ev) => setTeacherEdit({ ...teacherEdit, gender: ev.target.value as Gender })}><option value="M">{c.M}</option><option value="F">{c.F}</option></select></Field>
            </>}
            <Field label={e.status}><select aria-label={e.status} className={selectClass} value={teacherEdit.status} onChange={(ev) => setTeacherEdit({ ...teacherEdit, status: ev.target.value as TeacherStatus })}><option value="active">{e.statuses.active}</option><option value="inactive">{e.statuses.inactive}</option></select></Field>
            {teacherEdit.source !== "student" && <Field label={e.joinDate}><DateField value={teacherEdit.joinDate} onChange={(joinDate) => setTeacherEdit({ ...teacherEdit, joinDate })} /></Field>}
          </div>
          {teacherEdit.id && <>
            <section aria-label={e.teachingHistory} className="min-w-0 space-y-3 rounded-xl border bg-muted/30 p-3">
              <div><h3 className="font-semibold text-navy">{e.teachingHistory}</h3><p className="mt-1 text-sm text-muted-foreground">{e.historyPreserved}</p></div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-muted-foreground">{e.scheduledLessons}</dt><dd className="font-semibold">{lessons.filter((lesson) => lesson.teacherId === teacherEdit.id).length}</dd></div>
                <div><dt className="text-muted-foreground">{e.attendanceRecords}</dt><dd className="font-semibold">{records.filter((record) => record.teacherId === teacherEdit.id).length}</dd></div>
              </dl>
            </section>
            <div className="grid min-w-0 gap-2 rounded-xl border p-3 sm:grid-cols-2">
              {teacherEdit.source === "external" && <ConfirmButton label={e.resetPassword} question={e.resetPasswordConfirm} icon={<KeyRound className="h-4 w-4" />} onConfirm={resetExternalTeacher} />}
              <ConfirmButton label={teacherEdit.status === "active" ? e.endAppointment : e.reappoint} question={teacherEdit.status === "active" ? e.endAppointmentConfirm : e.reappointConfirm} icon={teacherEdit.status === "active" ? <Ban className="h-4 w-4" /> : <UserRound className="h-4 w-4" />} danger={teacherEdit.status === "active"} onConfirm={toggleTeacherAppointment} />
            </div>
          </>}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-navy">{e.classes}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {yearClasses.map((x) => (
                <label key={x.id} className="tap flex min-h-11 min-w-0 items-center gap-2 rounded-xl border px-3 text-sm">
                  <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={teacherEdit.classIds.includes(x.id)} onChange={(ev) => setTeacherEdit({ ...teacherEdit, classIds: ev.target.checked ? [...teacherEdit.classIds, x.id] : teacherEdit.classIds.filter((i) => i !== x.id) })} />
                  <span className="min-w-0 truncate">{x.name}</span>
                </label>
              ))}
            </div>
            {yearClasses.filter((x) => teacherEdit.classIds.includes(x.id) && levelsOf(classes, x.id).length).map((x) => (
              <div key={x.id} className="min-w-0 space-y-1">
                <p className="text-sm text-muted-foreground">{x.name} · {t.students.classLevel} — {t.students.allLevels}</p>
                <div className="flex flex-wrap gap-2">
                  {levelsOf(classes, x.id).map((l) => { const key = `${x.id}:${l.id}`; const on = (teacherEdit.levelKeys ?? []).includes(key); return (
                    <label key={key} className="tap flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm">
                      <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={on} onChange={(ev) => setTeacherEdit({ ...teacherEdit, levelKeys: ev.target.checked ? [...(teacherEdit.levelKeys ?? []), key] : (teacherEdit.levelKeys ?? []).filter((k) => k !== key) })} />
                      <span className="min-w-0 break-words">{l.name}</span>
                    </label>); })}
                </div>
              </div>
            ))}
          </fieldset>
        </Editor>
      )}

      <Dialog open={!!teacherCredentials} onOpenChange={(open) => { if (!open) setTeacherCredentials(null); }}>
        {teacherCredentials && <SafeDialogContent data-testid="teacher-credentials-dialog"><DialogHeader className={safeDialog.header}><DialogTitle>{e.teacherCredentialsTitle}</DialogTitle><DialogDescription>{e.teacherCredentialsHint}</DialogDescription></DialogHeader><DialogBody><dl className="min-w-0 space-y-3 break-all"><div><dt className="text-sm text-muted-foreground">{e.name}</dt><dd className="font-medium">{teacherCredentials.fullName}</dd></div><div><dt className="text-sm text-muted-foreground">{e.username}</dt><dd><CopyUsername value={teacherCredentials.username} /></dd></div><div><dt className="text-sm text-muted-foreground">{e.initialPassword}</dt><dd><CopyUsername value={teacherCredentials.password} label={e.initialPassword} /></dd></div></dl></DialogBody><DialogFooter className={safeDialog.footer}><Button className="tap" onClick={() => setTeacherCredentials(null)}>{e.done}</Button></DialogFooter></SafeDialogContent>}
      </Dialog>

      {lessonEdit && assign && (
        <Editor title={lessonEdit.id ? e.editLesson : e.addLesson} close={() => setLessonEdit(null)} submit={saveLesson} busy={false}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Pick label={e.class} value={lessonEdit.classId} onChange={(v) => setLessonEdit({ ...lessonEdit, classId: v, level_id: undefined })} options={yearClasses} />
            <LevelPick classes={classes} classId={lessonEdit.classId} value={lessonEdit.level_id} onChange={(v) => setLessonEdit({ ...lessonEdit, level_id: v })} />
            <Pick label={e.teacher} value={lessonEdit.teacherId} onChange={(v) => setLessonEdit({ ...lessonEdit, teacherId: v })} options={teachers.filter((x) => x.status === "active").map((x) => ({ id: x.id, name: x.fullName }))} />
            <Text label={e.subject} value={lessonEdit.subject} onChange={(v) => setLessonEdit({ ...lessonEdit, subject: v })} required />
            <Field label={e.day}><select className={selectClass} value={lessonEdit.day} onChange={(ev) => setLessonEdit({ ...lessonEdit, day: ev.target.value as Weekday })}>{DAYS.map((d) => <option key={d} value={d}>{e.days[d]}</option>)}</select></Field>
            <Text label={e.start} type="time" value={lessonEdit.start} onChange={(v) => setLessonEdit({ ...lessonEdit, start: v })} />
            <Text label={e.end} type="time" value={lessonEdit.end} onChange={(v) => setLessonEdit({ ...lessonEdit, end: v })} />
            <Text label={e.room} value={lessonEdit.room} onChange={(v) => setLessonEdit({ ...lessonEdit, room: v })} />
          </div>
          {clash && (
            <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <p className="font-semibold">{e.errors[clash.error]}</p>
              {clash.withText && <p className="mt-1 break-words">{e.clashWith}: {clash.withText}</p>}
            </div>
          )}
          {lessonEdit.id && manage && (
            <Button type="button" variant="outline" className="tap min-h-11 w-full text-destructive" onClick={() => { if (lessonEdit.id) useDb.getState().removeSchedule(lessonEdit.id); setLessonEdit(null); toast.success(e.saved); }}><Trash2 className="h-4 w-4" />{e.removeLesson}</Button>
          )}
        </Editor>
      )}

      {attEdit && (
        <Editor title={e.record} close={() => setAttEdit(null)} submit={saveAtt} busy={false}>
          <Pick label={e.teacher} value={attEdit.teacherId} onChange={(v) => setAttEdit({ ...attEdit, teacherId: v })} options={teachers.map((x) => ({ id: x.id, name: x.fullName }))} />
          <Field label={e.date}><DateField value={attEdit.date} onChange={(date) => setAttEdit({ ...attEdit, date })} /></Field>
          <Field label={e.status}><select className={selectClass} value={attEdit.status} onChange={(ev) => setAttEdit({ ...attEdit, status: ev.target.value as TeacherSessionStatus })}>{SESSION.map((s) => <option key={s} value={s}>{e.sessionStatus[s]}</option>)}</select></Field>
        </Editor>
      )}

    </div>
  );
}
