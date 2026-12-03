import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { studentTimetable, type StudentTimetableRow } from "@/lib/rules/education";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter, SafeDialogContent, DialogBody, safeDialog } from "@/components/common/AdaptiveDialog";

export function useStudentTimetable(studentId: string | undefined): StudentTimetableRow[] {
  const db = useDb();
  const student = studentId ? db.students.find((s) => s.id === studentId) : undefined;
  return studentTimetable(student, db.tenantId, db.classes, db.lessonSchedules, db.teachers);
}

/** Table on tablet/desktop, stacked cards on phones. */
export function TimetableList({ rows }: { rows: StudentTimetableRow[] }) {
  const x = t.dashboard.timetable, days = t.phase2.education.days, none = t.workspace.none;
  if (!rows.length) return <EmptyState title={x.empty} />;
  return <>
    <ul className="space-y-2 md:hidden" aria-label={x.title}>{rows.map((r) => <li key={r.id} className="rounded-2xl border bg-card p-3">
      <p className="break-words font-semibold">{r.subject}</p>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">{x.teacher}</dt><dd className="min-w-0 break-words">{r.teacherName || none}</dd>
        <dt className="text-muted-foreground">{x.day}</dt><dd>{days[r.day]}</dd>
        <dt className="text-muted-foreground">{x.time}</dt><dd>{r.start}–{r.end}</dd>
        <dt className="text-muted-foreground">{x.place}</dt><dd className="min-w-0 break-words">{r.room || none}</dd>
      </dl></li>)}</ul>
    <div className="hidden overflow-x-auto md:block"><table className="w-full text-sm"><thead><tr className="border-b text-left text-muted-foreground">{[x.day, x.time, x.subject, x.teacher, x.place].map((h) => <th key={h} scope="col" className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-b last:border-0"><td className="px-2 py-2">{days[r.day]}</td><td className="whitespace-nowrap px-2 py-2">{r.start}–{r.end}</td><td className="break-words px-2 py-2 font-medium">{r.subject}</td><td className="break-words px-2 py-2">{r.teacherName || none}</td><td className="break-words px-2 py-2">{r.room || none}</td></tr>)}</tbody></table></div>
  </>;
}

export function TimetableDialogButton({ rows, className }: { rows: StudentTimetableRow[]; className?: string }) {
  const [open, setOpen] = useState(false); const x = t.dashboard.timetable;
  return <Dialog open={open} onOpenChange={setOpen}>
    <Button variant="ghost" onClick={() => setOpen(true)} className={className}><CalendarClock className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-words">{x.open}</span></Button>
    {open && <SafeDialogContent>
      <DialogHeader className={safeDialog.header}><DialogTitle>{x.title}</DialogTitle><DialogDescription>{x.hint}</DialogDescription></DialogHeader>
      <DialogBody><TimetableList rows={rows} /></DialogBody>
      <DialogFooter className={safeDialog.footer}><Button variant="outline" className="tap" onClick={() => setOpen(false)}>{x.close}</Button></DialogFooter>
    </SafeDialogContent>}
  </Dialog>;
}
