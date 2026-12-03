import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { Panel } from "@/components/common/Panel";
import { UserAvatar } from "@/components/common/UserAvatar";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { StudentTimetableRow } from "@/lib/rules/education";
import type { Student } from "@/types/models";

/** Who the student is and what comes next in class; leadership never changes any of it. */
export function StudentSummaryCard({ student, rows }: { student: Student; rows: StudentTimetableRow[] }) {
  const classes = useDb((s) => s.classes), divisions = useDb((s) => s.divisions), levels = useDb((s) => s.levels);
  const L = t.studentLeadership, st = t.students, none = t.workspace.none, days = t.phase2.education.days;
  const teachers = Array.from(new Set(rows.map((r) => r.teacherName).filter(Boolean)));
  const facts: Array<[string, string]> = [
    [st.code, student.code],
    [t.organization.division, divisions.find((x) => x.id === student.division_id)?.name ?? none],
    [st.level, levels.find((x) => x.id === student.level_id)?.name ?? none],
    [st.class, classes.find((c) => c.id === student.classId)?.name ?? none],
  ];
  return (
    <Panel title={L.summaryTitle}>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
          <UserAvatar user={{ fullName: student.fullName, photoUrl: student.photoConsent ? student.photoUrl : undefined }} className="h-16 w-16" />
          <div className="min-w-0">
            <p className="break-words text-lg font-bold text-navy">{student.fullName}</p>
            <StatusBadge status={student.status} label={(st as Record<string, unknown>)[student.status] as string | undefined ?? student.status} className="mt-1" />
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 break-words font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="min-w-0 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-navy">{L.assignedTeachers}</h3>
            <p className="mt-1 break-words text-sm text-muted-foreground">{teachers.length ? teachers.join("፣ ") : L.noTeachers}</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-navy">{L.nextLessons}</h3>
            {rows.length ? (
              <ul className="mt-1 divide-y text-sm">
                {rows.slice(0, 3).map((r) => (
                  <li key={r.id} className="break-words py-2">
                    <span className="font-medium">{days[r.day]} · {r.start}–{r.end}</span> · {r.subject}
                    {r.room && <span className="text-muted-foreground"> · {r.room}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-sm text-muted-foreground">{t.dashboard.timetable.empty}</p>}
          </div>
        </div>
      </div>
    </Panel>
  );
}
