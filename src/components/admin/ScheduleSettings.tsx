import { useMemo, useState } from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useDb } from "@/stores/db";
import { Panel } from "@/components/common/Panel";
import { Field } from "@/components/common/Field";
import { LevelPick } from "@/components/common/LevelPick";
import { Button } from "@/components/ui/button";
import { Editor, Pick, Records, Text } from "@/components/finance/ModuleUi";
import { cleanLevel } from "@/lib/rules/classes";
import { canAssignTeachers, findScheduleConflict, type ScheduleError } from "@/lib/rules/education";
import { submitOrQueue } from "@/lib/sync-queue";
import { t } from "@/i18n";
import type { LessonSchedule, Weekday } from "@/types/models";

import { useCurrentUser } from "@/hooks/use-session";

const e = t.phase2.education;
const a = t.admin;
const DAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
type LessonDraft = { id?: string; classId: string; level_id?: string | undefined; teacherId: string; subject: string; day: Weekday; start: string; end: string; room: string };

/** School-owned day/time slots shared by teacher schedules and attendance recording. */
export function ScheduleSettings() {
  const db = useDb();
  const manage = canAssignTeachers(useCurrentUser()?.role);
  const activeYear = db.academicYears.find((year) => year.status === "active") ?? db.academicYears[0];
  const classes = db.classes.filter((schoolClass) => schoolClass.academicYearId === activeYear?.id);
  const [draft, setDraft] = useState<LessonDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const lessons = db.lessonSchedules.filter((lesson) => lesson.academicYearId === activeYear?.id);
  const className = (id: string, level?: string) => {
    const schoolClass = db.classes.find((candidate) => candidate.id === id);
    const levelName = schoolClass?.sublevels?.find((candidate) => candidate.id === level)?.name;
    return `${schoolClass?.name ?? "—"}${levelName ? ` — ${levelName}` : ""}`;
  };
  const teacherName = (id: string) => db.teachers.find((teacher) => teacher.id === id)?.fullName ?? "—";
  const clash = useMemo(() => {
    if (!draft || !activeYear || !draft.teacherId) return null;
    return findScheduleConflict({ ...draft, tenant_id: db.tenantId ?? "", academicYearId: activeYear.id }, db.lessonSchedules);
  }, [draft, activeYear, db.tenantId, db.lessonSchedules]);

  const openNew = () => setDraft({ classId: classes[0]?.id ?? "", teacherId: "", subject: "", day: "sun", start: "08:00", end: "09:00", room: "" });
  const save = async () => {
    if (!draft || !activeYear || busy) return;
    if (!draft.classId || !draft.teacherId || !draft.subject.trim()) { toast.error(t.validation.required); return; }
    const schoolClass = db.classes.find((candidate) => candidate.id === draft.classId);
    const level = cleanLevel(db.classes, draft.classId, draft.level_id);
    setBusy(true);
    try {
      const { level_id: _level, ...rest } = draft;
      const result = await submitOrQueue({ kind: "schedule_save", data: {
        ...rest,
        academicYearId: activeYear.id,
        subject: draft.subject.trim(),
        ...(schoolClass?.division_id ? { division_id: schoolClass.division_id } : {}),
        ...(level ? { level_id: level } : {}),
      } }, `${draft.subject} — ${className(draft.classId, level)}`);
      if (!result.ok) { toast.error(e.errors[result.error as ScheduleError] ?? result.error); return; }
      toast.success(result.queued ? e.queued : e.saved);
      setDraft(null);
    } catch { toast.error(t.students.failed); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await submitOrQueue({ kind: "schedule_remove", data: { id } }, e.removeLesson);
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(result.queued ? e.queued : e.saved);
      setDraft(null);
    } catch { toast.error(t.students.failed); } finally { setBusy(false); }
  };

  return <Panel title={a.dynamicSchedules} actions={manage ? <Button className="tap" onClick={openNew} disabled={!activeYear || !classes.length}><Plus className="h-4 w-4" />{e.addLesson}</Button> : undefined}>
    <p className="mb-4 flex items-start gap-2 text-sm text-muted-foreground"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />{a.dynamicSchedulesHint}</p>
    <Records headers={[e.dayTime, e.classLevel, e.subject, e.teacher]} emptyTitle={e.noLessons} rows={lessons.map((lesson) => ({
      id: lesson.id,
      ...(manage ? { onOpen: () => setDraft({ id: lesson.id, classId: lesson.classId, ...(lesson.level_id ? { level_id: lesson.level_id } : {}), teacherId: lesson.teacherId, subject: lesson.subject, day: lesson.day, start: lesson.start, end: lesson.end, room: lesson.room }) } : {}),
      cells: [`${e.days[lesson.day]} · ${lesson.start}–${lesson.end}`, className(lesson.classId, lesson.level_id), lesson.subject, teacherName(lesson.teacherId)],
    }))} />
    {draft && manage && <Editor title={draft.id ? e.editLesson : e.addLesson} close={() => { if (!busy) setDraft(null); }} submit={save} busy={busy}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick label={e.class} value={draft.classId} onChange={(classId) => setDraft({ ...draft, classId, level_id: undefined })} options={classes} />
        <LevelPick classes={db.classes} classId={draft.classId} value={draft.level_id} onChange={(level_id) => setDraft({ ...draft, level_id })} />
        <Pick label={e.teacher} value={draft.teacherId} onChange={(teacherId) => setDraft({ ...draft, teacherId })} options={db.teachers.filter((teacher) => teacher.status === "active").map((teacher) => ({ id: teacher.id, name: teacher.fullName }))} />
        <Text label={e.subject} value={draft.subject} onChange={(subject) => setDraft({ ...draft, subject })} required />
        <Field label={e.day}><select aria-label={e.day} className="tap min-h-11 w-full rounded-xl border bg-card px-3" value={draft.day} onChange={(event) => setDraft({ ...draft, day: event.target.value as Weekday })}>{DAYS.map((day) => <option key={day} value={day}>{e.days[day]}</option>)}</select></Field>
        <Text label={e.room} value={draft.room} onChange={(room) => setDraft({ ...draft, room })} />
        <Text label={e.start} type="time" value={draft.start} onChange={(start) => setDraft({ ...draft, start })} required />
        <Text label={e.end} type="time" value={draft.end} onChange={(end) => setDraft({ ...draft, end })} required />
      </div>
      {clash && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{e.errors[clash.error]}</p>}
      {draft.id && <Button type="button" variant="outline" className="tap min-h-11 w-full text-destructive" disabled={busy} onClick={() => { if (draft.id) void remove(draft.id); }}><Trash2 className="h-4 w-4" />{e.removeLesson}</Button>}
    </Editor>}
  </Panel>;
}
