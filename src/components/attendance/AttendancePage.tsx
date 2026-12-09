import { activeStudentYear } from '@/lib/rules/student-years';
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useQuickDone, type Quick } from "@/components/quick/quick";
import { useDb } from "@/stores/db";
import { useCan, useCurrentUser } from "@/hooks/use-session";
import { RequirePerm } from "@/components/common/RequirePerm";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Field } from "@/components/common/Field";
import { DateField } from "@/components/common/DateField";
import { DateText } from "@/components/common/DateText";
import { UserAvatar } from "@/components/common/UserAvatar";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, SafeDialogContent, DialogBody, DialogFooter, DialogHeader, DialogTitle, DialogDescription, safeDialog } from "@/components/common/AdaptiveDialog";
import { selectClass } from "@/components/finance/ModuleUi";
import { rowOpen } from "@/components/common/clickable";
import type { AttendanceRecord, AttendanceSession, AttendanceSource, AttendanceStatus, Weekday } from "@/types/models";
import { t } from "@/i18n";
import { formatEthDate, todayIso } from "@/lib/ethiopian-calendar";
import { SESSION_DAYS, manualSessionName, validSessionTime, weekdayOfDate, attendanceForRole, attendanceRoster, attendanceScheduleOptions, attendanceSessionName, attendanceSource, findSessionConflict, studentSummary, summarize } from "@/lib/rules/attendance";
import { submitOrQueue, useSyncQueue } from "@/lib/sync-queue";

const a = t.attendance;
const dayLabels = t.phase2.education.days;
const statuses: AttendanceStatus[] = ["present", "absent", "late"];
export function AttendancePage({ quick }: { quick?: Quick } = {}) {
  const db = useDb(), user = useCurrentUser(), record = useCan("attendance.record");
  const membership = user?.role === "membership_head";
  const oversight = user?.role === "school_manager" || user?.role === "manager";
  const source: AttendanceSource = membership ? "membership" : "teacher";
  const [stream, setStream] = useState<AttendanceSource>("teacher");
  const [recording, setRecording] = useState(!!quick?.action.startsWith("record"));
  const [group, setGroup] = useState(quick?.action.startsWith("record:") ? quick.action.slice(7) : membership ? "membership:all" : "");
  const [date, setDate] = useState(todayIso), [scheduleId, setScheduleId] = useState("");
  const [day, setDay] = useState<Weekday | "">(() => weekdayOfDate(todayIso()) ?? ""), [time, setTime] = useState("");
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [busy, setBusy] = useState(false), [detailId, setDetailId] = useState<string | null>(null);
  const [correction, setCorrection] = useState<AttendanceSession | null>(null), [reason, setReason] = useState("");
  const [historyGroup, setHistoryGroup] = useState(""), [historyDate, setHistoryDate] = useState("");
  useEffect(() => { void useSyncQueue.getState().load(); }, []);
  useQuickDone(quick, recording || !!detailId || !!correction);
  const assigned = (id: string) => db.classes.some(c => c.id === id && (c.teacherIds.includes(user?.id ?? "") || user?.classIds?.includes(id)));
  const year = activeStudentYear(db);
  const classes = db.classes.filter(c => c.academicYearId === year?.id && (membership || assigned(c.id)));
  const groups = [...(membership ? [{ id: "membership:all", name: a.allMembers }] : []), ...classes];
  const groupName = (id: string) => id === "membership:all" ? a.allMembers : id.startsWith("division:") ? db.divisions.find(d => d.id === id.slice(9))?.name : db.classes.find(c => c.id === id)?.name;
  const roster = db.tenantId && db.tenantSlug ? attendanceRoster(db.students, db.classes, group, year?.id ?? "", source, { id: db.tenantId, slug: db.tenantSlug }) : [];
  const scheduleOptions = attendanceScheduleOptions(db.lessonSchedules, group, year?.id ?? "", date, source);
  const selectedSchedule = scheduleOptions.find((lesson) => lesson.id === scheduleId);
  const sessionName = selectedSchedule ? attendanceSessionName(selectedSchedule, db.classes, source === "membership") : day && validSessionTime(time) ? manualSessionName(day, time, dayLabels) : "";
  const visible = attendanceForRole(db.attendanceSessions, user?.role, oversight ? stream : undefined)
    .filter(s => user?.role === "student" ? s.records.some(r => r.studentId === user.studentId) : user?.role !== "teacher" || assigned(s.classId));
  const history = visible.filter(s => (!historyGroup || s.classId === historyGroup) && (!historyDate || s.date === historyDate)).sort((x, y) => y.date.localeCompare(x.date));
  const detail = history.find(s => s.id === detailId);
  const historyGroups = Array.from(new Set(visible.map(s => s.classId)));
  const own = user?.studentId ? studentSummary(visible, user.studentId) : null;
  const canCorrect = (s: AttendanceSession) => record && attendanceSource(s) === source && (membership || assigned(s.classId));
  const complete = roster.length > 0 && roster.every(st => !!marks[st.id]);
  const change = (run: () => void) => { if (Object.keys(marks).length) { toast.error(a.unsaved); return; } run(); };
  const toggles = (id: string, status: AttendanceStatus | undefined, update: (s: AttendanceStatus) => void) => <div className="flex flex-wrap gap-1" role="group" aria-label={db.students.find(st => st.id === id)?.fullName ?? a.name}>{statuses.map(s => <Button type="button" key={s} variant={s === status ? "default" : "outline"} className="tap min-h-11 px-3" aria-pressed={s === status} disabled={busy} onClick={() => update(s)}>{a[s]}</Button>)}</div>;
  async function submit() {
    if (busy || !record || !year || !complete || !groups.some(g => g.id === group) || !date || date > todayIso() || date < year.startDate || date > year.endDate || !sessionName) { toast.error(a.invalid); return; }
    const key = { classId: group, academicYearId: year.id, date, sessionName, source, ...(selectedSchedule ? { scheduleId: selectedSchedule.id } : day && time ? { day, time } : {}) };
    if (findSessionConflict(db.attendanceSessions, key)) { toast.error(a.conflict); return; }
    const records: AttendanceRecord[] = [];
    for (const st of roster) { const status = marks[st.id]; if (!status) return; records.push({ studentId: st.id, status, source }); }
    setBusy(true);
    try {
      const result = await submitOrQueue({ kind: "attendance", data: { ...key, records } }, `${a.title} — ${groupName(group)} — ${formatEthDate(date)}`);
      if (!result.ok) { toast.error(result.conflict ? a.conflict : result.error); return; }
      toast.success(result.queued ? a.queued : a.success); setMarks({}); setScheduleId(""); setTime(""); setRecording(false);
    } catch { toast.error(a.failed); } finally { setBusy(false); }
  }
  async function correct() {
    if (!correction || busy || !reason.trim() || !canCorrect(correction)) return;
    setBusy(true);
    try {
      const result = await submitOrQueue({ kind: "attendance_correct", data: { id: correction.id, records: correction.records, reason: reason.trim() } }, `${a.correct} — ${groupName(correction.classId)}`);
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(result.queued ? a.queued : a.success); setCorrection(null);
    } catch { toast.error(a.failed); } finally { setBusy(false); }
  }
  const counts = summarize(history.flatMap(s => s.records.map(r => r.status)));
  return <RequirePerm perm="attendance.view"><div className="min-w-0 space-y-5">
    {!quick && <>
      <PageHeader title={a.title} description={membership ? a.membershipStream : a.description} actions={record && <Button className="tap" onClick={() => { setMarks({}); setRecording(true); }}><Plus className="h-4 w-4" />{a.record}</Button>} />
      {oversight && <div role="group" aria-label={a.source} className="grid gap-2 sm:grid-cols-2">{(["teacher", "membership"] as const).map(s => <Button key={s} className="h-auto min-h-12 whitespace-normal py-3 text-left" variant={stream === s ? "default" : "outline"} aria-pressed={stream === s} onClick={() => { setStream(s); setHistoryGroup(""); setDetailId(null); }}>{s === "teacher" ? a.teacherStream : a.membershipStream}</Button>)}</div>}
      {(oversight || membership) && <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[[a.recordedStudents, new Set(history.flatMap(s => s.records.filter(r => r.status !== "absent").map(r => r.studentId))).size], [a.present, counts.present], [a.absent, counts.absent], [a.late, counts.late]].map(([label, value]) => <div key={label} className="min-w-0 border-b py-3"><dt className="break-words text-sm text-muted-foreground">{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}</dl>}
      {own && <Panel title={a.own}><div className="flex flex-wrap gap-4">{statuses.map(s => <p key={s}>{a[s]}: {own[s]}</p>)}<p>{a.percent}: {Math.round(own.percent)}%</p></div></Panel>}
      <Panel title={a.history}>
        <div className="mb-4 grid gap-3 sm:grid-cols-2"><Field label={a.group}><select className={selectClass} value={historyGroup} onChange={e => setHistoryGroup(e.target.value)}><option value="">{a.all}</option>{historyGroups.map(id => <option key={id} value={id}>{groupName(id)}</option>)}</select></Field><Field label={a.date}><DateField value={historyDate} onChange={setHistoryDate} /><Button variant="ghost" onClick={() => setHistoryDate("")}>{a.all}</Button></Field></div>
        {!history.length ? <p>{a.empty}</p> : <div className="grid gap-4 md:grid-cols-2">{history.map(s => { const sum = summarize(s.records.map(r => r.status)); const mine = user?.role === "student" ? s.records.find(r => r.studentId === user.studentId) : undefined; return <article key={s.id} {...rowOpen(() => setDetailId(s.id))} className="row-click min-w-0 space-y-3 rounded-lg border bg-card p-4 shadow-card"><h3 className="break-words font-semibold">{groupName(s.classId)}</h3><p className="text-sm text-muted-foreground"><DateText iso={s.date} /> · {s.sessionName}</p><p className="break-words text-xs text-muted-foreground">{attendanceSource(s) === "membership" ? a.membershipStream : a.teacherStream}</p><div className="flex flex-wrap gap-2">{mine ? <StatusBadge status={mine.status} label={a[mine.status]} /> : statuses.map(status => <StatusBadge key={status} status={status} label={`${a[status]} ${sum[status]}`} />)}</div></article>; })}</div>}
      </Panel>
    </>}
    <Dialog open={recording && record} onOpenChange={o => { if (!busy) setRecording(o); }}><SafeDialogContent sizing="wide" className="sm:max-w-4xl" sheetClassName="max-w-4xl"><DialogHeader className={safeDialog.header}><DialogTitle>{quick?.title ?? a.record}</DialogTitle><DialogDescription>{membership ? a.membershipStream : a.teacherStream} · {year?.name}</DialogDescription></DialogHeader><DialogBody>
      <div className="grid gap-3 md:grid-cols-2"><Field label={a.group}><select className={selectClass} value={group} disabled={busy} onChange={e => change(() => { setGroup(e.target.value); setScheduleId(""); })}><option value="">{a.select}</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field><Field label={a.date}><DateField value={date} onChange={v => change(() => { setDate(v); setScheduleId(""); setDay(weekdayOfDate(v) ?? ""); })} /></Field></div><fieldset className="min-w-0 space-y-3 rounded-lg border p-3"><legend className="px-1 text-sm font-semibold">{a.session}</legend><div className="grid gap-3 sm:grid-cols-2"><Field label={a.sessionDay}><select aria-label={a.sessionDay} className={selectClass} value={day} disabled={busy || !!selectedSchedule} onChange={e => change(() => setDay(e.target.value as Weekday | ""))}><option value="">{a.select}</option>{SESSION_DAYS.map(d => <option key={d} value={d}>{dayLabels[d]}</option>)}</select></Field><Field label={a.sessionTime}><Input aria-label={a.sessionTime} type="time" value={time} disabled={busy || !!selectedSchedule} onChange={e => change(() => setTime(e.target.value))} /></Field></div>{scheduleOptions.length > 0 && <Field label={a.fromSchedule}><select aria-label={a.fromSchedule} className={selectClass} value={scheduleId} disabled={busy} onChange={e => change(() => setScheduleId(e.target.value))}><option value="">{a.manualSession}</option>{scheduleOptions.map(lesson => <option key={lesson.id} value={lesson.id}>{attendanceSessionName(lesson, db.classes, source === "membership")}</option>)}</select></Field>}{sessionName && <p className="break-words text-sm text-muted-foreground">{sessionName}</p>}</fieldset>
      <fieldset disabled={busy} className="mt-4 min-w-0 space-y-3"><legend>{a.markAll}</legend><div className="flex flex-wrap gap-2">{statuses.map(status => <Button key={status} variant="outline" disabled={!roster.length} onClick={() => setMarks(Object.fromEntries(roster.map(st => [st.id, status])))}>{a[status]}</Button>)}<Button variant="ghost" onClick={() => setMarks({})}>{a.clear}</Button></div>{!roster.length ? <p>{a.empty}</p> : roster.map(st => <article key={st.id} className="flex min-w-0 flex-col gap-3 border-b py-3 sm:flex-row sm:items-center sm:justify-between"><p className="flex min-w-0 items-center gap-2 break-words"><UserAvatar user={st} className="h-8 w-8 shrink-0" /><span className="min-w-0 break-words">{st.fullName}</span></p>{toggles(st.id, marks[st.id], status => setMarks(m => ({ ...m, [st.id]: status })))}</article>)}</fieldset>
    </DialogBody><DialogFooter className={safeDialog.footer}><Button variant="outline" disabled={busy} onClick={() => setRecording(false)}>{a.cancel}</Button><Button disabled={busy || !complete || !sessionName} onClick={() => void submit()}>{a.submit}</Button></DialogFooter></SafeDialogContent></Dialog>
    {detail && <Dialog open onOpenChange={o => { if (!o) setDetailId(null); }}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{groupName(detail.classId)} · {detail.sessionName}</DialogTitle><DialogDescription><DateText iso={detail.date} /> · {attendanceSource(detail) === "membership" ? a.membershipStream : a.teacherStream}</DialogDescription></DialogHeader><DialogBody><ul className="space-y-2">{detail.records.filter(r => user?.role !== "student" || r.studentId === user.studentId).map(r => <li key={r.studentId} className="flex min-w-0 items-center justify-between gap-3 border-b py-3"><span className="min-w-0 break-words">{db.students.find(st => st.id === r.studentId)?.fullName}</span><StatusBadge status={r.status} label={a[r.status]} /></li>)}</ul></DialogBody><DialogFooter className={safeDialog.footer}><Button variant="outline" onClick={() => setDetailId(null)}>{t.actions.close}</Button>{canCorrect(detail) && <Button onClick={() => { setCorrection({ ...detail, records: detail.records.map(r => ({ ...r })) }); setReason(""); setDetailId(null); }}>{a.correct}</Button>}</DialogFooter></SafeDialogContent></Dialog>}
    {correction && <Dialog open onOpenChange={o => { if (!o && !busy) setCorrection(null); }}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{a.correct}</DialogTitle><DialogDescription>{a.reasonRequired}</DialogDescription></DialogHeader><DialogBody><div className="space-y-3">{correction.records.map(r => <article key={r.studentId} className="space-y-2 border-b py-3"><p className="break-words">{db.students.find(st => st.id === r.studentId)?.fullName}</p>{toggles(r.studentId, r.status, status => setCorrection({ ...correction, records: correction.records.map(x => x.studentId === r.studentId ? { ...x, status } : x) }))}</article>)}<Field label={a.reason} htmlFor="correction-reason"><Input id="correction-reason" value={reason} onChange={e => setReason(e.target.value)} /></Field></div></DialogBody><DialogFooter className={safeDialog.footer}><Button variant="outline" disabled={busy} onClick={() => setCorrection(null)}>{a.cancel}</Button><Button disabled={busy || !reason.trim()} onClick={() => void correct()}>{a.submit}</Button></DialogFooter></SafeDialogContent></Dialog>}
  </div></RequirePerm>;
}
