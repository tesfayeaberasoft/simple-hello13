import { studentYearLocked, studentInYear } from "@/lib/rules/student-years";
import { ScrollableStrip } from "@/components/common/ScrollableStrip";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CalendarCheck, KeyRound, Pencil, UserCheck, UserPlus, UserX } from "lucide-react";
import { useDb, type NewStudent } from "@/stores/db";
import { useCan, useCurrentUser } from "@/hooks/use-session";
import { Panel } from "@/components/common/Panel";
import { Field } from "@/components/common/Field";
import { LevelPick } from "@/components/common/LevelPick";
import { DateField } from "@/components/common/DateField";
import { DateText } from "@/components/common/DateText";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/finance/ModuleUi";
import { students as s } from "@/i18n/am/students";
import { studentSummary } from "@/lib/rules/attendance";
import { formatETB } from "@/lib/format";
import { formatEthiopianMonth, todayIso } from "@/lib/ethiopian-calendar";
import type { SchoolClass } from "@/types/models";
import { ConfirmButton } from "@/components/common/ConfirmButton";
import { DetailGrid } from "@/components/common/DetailGrid";
import { TempPassword } from "@/components/admin/TempPassword";
import { admin as c } from "@/i18n/am/admin";
import { t } from "@/i18n";
import { Copy } from "lucide-react";
import { isValidUsername, normalizeUsername, studentUsername, takenUsernames } from "@/lib/rules/student-username";
import { StudentDocuments } from "@/components/students/StudentDocuments";

/** Username chip with a copy-to-clipboard button. */
export function CopyUsername({ value, label = s.username }: { value: string; label?: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="truncate rounded-md bg-brand/10 px-2 py-0.5 font-mono text-sm text-navy">{value}</span>
      <button
        type="button"
        className="tap inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-brand-deep"
        aria-label={`${s.copy} ${label}`}
        onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard?.writeText(value).then(() => toast.success(s.copied), () => toast.error(s.failed));
        }}
      >
        <Copy className="h-4 w-4" aria-hidden />
      </button>
    </span>
  );
}

export const studentFields = ["fullName", "christianName", "phone", "address", "guardianName", "guardianPhone", "guardianRelation", "notes"] as const;

export function newStudent(): NewStudent {
  return { fullName: "", firstName: "", middleName: "", lastName: "", emergencyContactName: "", emergencyContactPhone: "", christianName: "", gender: "M", birthDate: "", phone: "", address: "", guardianName: "", guardianPhone: "", guardianRelation: "", photoConsent: false, classId: "", notes: "" };
}

export function validStudent(st: NewStudent, classes: SchoolClass[], allowIncomplete = false): boolean {
  const day = new Date(st.birthDate + "T00:00:00Z");
  const phone = (v: string) => !v || /^(?:\+251|0)[1-9]\d{8}$/.test(v.replace(/[ -]/g, ""));
  return (!!st.fullName.trim() || !!st.firstName?.trim() && !!st.lastName?.trim()) && phone(st.phone) && phone(st.guardianPhone) && phone(st.emergencyContactPhone ?? "") && (allowIncomplete && !st.birthDate || /^\d{4}-\d{2}-\d{2}$/.test(st.birthDate) && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === st.birthDate && st.birthDate <= todayIso()) && (allowIncomplete && !st.classId || classes.some((c) => c.id === st.classId)) && (st.gender === "M" || st.gender === "F");
}

export function StudentFields({ value, onChange, classes }: { value: NewStudent; onChange: (v: NewStudent) => void; classes: SchoolClass[] }) {
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Field label={s.username} htmlFor="username">
        <Input id="username" className="tap font-mono" autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder={s.usernameHint} value={value.username ?? ""} onChange={(e) => onChange({ ...value, username: e.target.value.toLowerCase() })} />
      </Field>
      {(["firstName", "middleName", "lastName"] as const).map((key) => (
        <Field key={key} label={t.membershipLeadership[key]} htmlFor={key}>
          <Input id={key} className="tap" value={value[key] ?? ""} onChange={(event) => {
            const next = { ...value, [key]: event.target.value };
            const fullName = [next.firstName, next.middleName, next.lastName].filter(Boolean).join(" ");
            onChange({ ...next, fullName });
          }} />
        </Field>
      ))}
      {studentFields.map((k) => (
        <Field key={k} label={s[k]} htmlFor={k}>
          <Input id={k} className="tap" value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
        </Field>
      ))}
      <Field label={s.birthDate}>
        <DateField value={value.birthDate} onChange={(birthDate) => onChange({ ...value, birthDate })} />
      </Field>
      <Field label={s.gender}>
        <select className={selectClass} value={value.gender} onChange={(e) => onChange({ ...value, gender: e.target.value as "M" | "F" })}>
          <option value="M">{s.M}</option>
          <option value="F">{s.F}</option>
        </select>
      </Field>
      <Field label={s.class}>
        <select className={selectClass} value={value.classId} onChange={(e) => { const { level_id: _drop, ...rest } = value; onChange({ ...rest, classId: e.target.value }); }}>
          <option value="">{t.dashboard.noClass}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>
      <LevelPick classes={classes} classId={value.classId} value={value.level_id} onChange={(level_id) => { const { level_id: _drop, ...rest } = value; onChange(level_id ? { ...rest, level_id } : rest); }} />
      <Field label={t.membershipLeadership.emergencyContactName} htmlFor="emergencyContactName">
        <Input id="emergencyContactName" className="tap" value={value.emergencyContactName ?? ""} onChange={(event) => onChange({ ...value, emergencyContactName: event.target.value })} />
      </Field>
      <Field label={t.membershipLeadership.emergencyContactPhone} htmlFor="emergencyContactPhone">
        <Input id="emergencyContactPhone" className="tap" type="tel" value={value.emergencyContactPhone ?? ""} onChange={(event) => onChange({ ...value, emergencyContactPhone: event.target.value })} />
      </Field>
      <Field label={t.membershipLeadership.photoPath} htmlFor="photoUrl" optional>
        <Input id="photoUrl" className="tap" type="url" value={value.photoUrl ?? ""} onChange={(event) => onChange({ ...value, photoUrl: event.target.value })} />
      </Field>
      <label className="tap flex min-h-11 items-center gap-3">
        <input type="checkbox" className="h-5 w-5 accent-brand" checked={value.photoConsent} onChange={(e) => onChange({ ...value, photoConsent: e.target.checked })} />
        {s.photoConsent}
      </label>
    </div>
  );
}

/** Whether the signed-in user may open this student's profile. */
export function useCanViewStudent(id: string): boolean {
  const db = useDb();
  const user = useCurrentUser();
  const view = useCan("students.view");
  const st = db.students.find((x) => x.id === id);
  const assigned = !!st && db.classes.some((c) => c.id === st.classId && (c.teacherIds.includes(user?.id ?? "") || user?.classIds?.includes(c.id)));
  return !!st && (user?.role === "student" ? user.studentId === id : view && (user?.role !== "teacher" || assigned));
}

function Block({ title, embedded, children, actions }: { title: ReactNode; embedded: boolean; children: ReactNode; actions?: ReactNode }) {
  if (!embedded) return <Panel title={title} actions={actions}>{children}</Panel>;
  return (
    <section className="space-y-3 border-t pt-4 first:border-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-navy">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Enrollment, sign-in account and the suspend / reset-password actions (FR-102). */
function StudentAccount({ id, embedded, readOnly = false }: { id: string; embedded: boolean; readOnly?: boolean }) {
  const db = useDb();
  const editPermission = useCan("students.edit");
  const edit = editPermission && !readOnly;
  const accounts = useCan("admin.users");
  const [temp, setTemp] = useState<string | null>(null);
  const st = db.students.find((x) => x.id === id);
  if (!st || (!edit && !accounts)) return null;
  const account = db.users.find((u) => u.studentId === id);
  const year = db.academicYears.find((y) => y.status === "active");
  const enrollment = st.enrollments.find((en) => en.academicYearId === year?.id);
  const active = st.status === "active";
  return (
    <Block title={s.accountSection} embedded={embedded}>
      <DetailGrid
        items={[
          [s.currentEnrollment, enrollment ? `${year?.name ?? ""} · ${db.classes.find((x) => x.id === enrollment.classId)?.name ?? s.empty} · ${s[enrollment.status]}` : s.noEnrollment, "wide"],
          [s.account, account ? <span className="font-mono">{account.username}</span> : s.noAccount],
          [c.status, account ? <StatusBadge status={account.active ? "active" : "inactive"} label={account.active ? c.active : c.inactive} /> : null],
          [c.lastLogin, account ? (account.lastLogin ? <DateText iso={account.lastLogin.slice(0, 10)} /> : c.never) : null],
        ]}
      />
      {account?.mustChangePassword && <p className="text-xs font-medium text-brand-deep">{c.mustChange}</p>}
      <div className="flex flex-wrap items-start gap-2">
        {edit &&
          (st.status === "graduated" ? (
            <p className="text-xs text-muted-foreground">{s.graduatedLocked}</p>
          ) : (
            <ConfirmButton
              label={active ? s.suspend : s.reactivate}
              question={active ? s.suspendConfirm : s.reactivateConfirm}
              danger={active}
              icon={active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
              onConfirm={() => {
                db.setStudentActive(id, !active);
                toast.success(active ? s.suspended : s.reactivated);
              }}
            />
          ))}
        {accounts &&
          (account ? (
            <ConfirmButton
              label={c.resetPassword}
              question={c.resetConfirm}
              icon={<KeyRound className="h-4 w-4" />}
              disabled={!account.active}
              reason={c.inactive}
              onConfirm={() => {
                setTemp(db.resetPassword(account.id));
                toast.success(c.tempPasswordReady);
              }}
            />
          ) : (
            <Button
              type="button"
              variant="outline"
              className="tap gap-2"
              onClick={() => {
                const res = db.bulkCreateStudentAccounts([id]);
                if (res.ok) toast.success(s.accountCreated);
                else toast.error(res.error);
              }}
            >
              <UserPlus className="h-4 w-4" />
              {s.createAccount}
            </Button>
          ))}
      </div>
      {temp && <TempPassword value={temp} />}
    </Block>
  );
}

/** Student details + inline edit; used inside the list modal and on the deep-link page. */
export function StudentProfile({ id, embedded = false, academicYearId, readOnly = false }: { id: string; embedded?: boolean; academicYearId?: string | undefined; readOnly?: boolean }) {
  const db = useDb();
  const user = useCurrentUser();
  const editPermission = useCan("students.edit");
  const showPassword = useCan("admin.users");
  const leadershipPermission = useCan("leadership.view");
  const canViewLeadership = leadershipPermission || user?.role === "student" && user.studentId === id;
  const allowed = useCanViewStudent(id);
  const [draft, setDraft] = useState<NewStudent | null>(null);
  const [status, setStatus] = useState<"active" | "inactive" | "transferred" | "graduated">("active");
  const [profileTab, setProfileTab] = useState<"personal" | "membership" | "leadership" | "attendance" | "academic" | "documents">("personal");
  const activeProfileTab = !canViewLeadership && profileTab === "leadership" ? "personal" : profileTab;
  const original = db.students.find((x) => x.id === id);
  const active = academicYearId ? db.academicYears.find(y => y.id === academicYearId) : db.academicYears.find(y => y.status === "active");
  const st = original && active ? studentInYear(original, active.id, active) ?? original : original;
  const edit = editPermission && !readOnly && !studentYearLocked(db, active?.id);
  const classes = db.classes.filter((c) => c.academicYearId === active?.id);
  if (!st || !allowed) return <p className="text-sm text-muted-foreground">{s.denied}</p>;
  const summary = studentSummary(db.attendanceSessions, id);

  if (draft && edit) {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!validStudent(draft, classes, !st.classId && !st.birthDate)) {
            toast.error(s.invalid);
            return;
          }
          const wanted = normalizeUsername(draft.username ?? "");
          if (!isValidUsername(wanted)) {
            toast.error(t.errors.usernameInvalid);
            return;
          }
          if (takenUsernames(db.students, db.users, id).some((u) => normalizeUsername(u) === wanted)) {
            toast.error(t.errors.usernameTaken);
            return;
          }
          db.updateStudent(id, { ...draft, ...(original?.classId !== st.classId ? { classId: original?.classId ?? draft.classId } : {}), status, enrollments: active && draft.classId && !st.enrollments.some(en => en.academicYearId === active.id) ? [...st.enrollments, { academicYearId: active.id, classId: draft.classId, status: "enrolled" }] : st.enrollments.map((en) => (en.academicYearId === active?.id ? { ...en, classId: draft.classId } : en)) }, active?.id);
          toast.success(s.success);
          setDraft(null);
        }}
      >
        <h3 className="font-semibold text-navy">{s.edit}</h3>
        <StudentFields value={draft} onChange={setDraft} classes={classes} />
        <Field label={s.status}>
          <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            {(["active", "inactive", "graduated"] as const).map((v) => (
              <option key={v} value={v}>{s[v]}</option>
            ))}
          </select>
        </Field>
        <div className="sticky bottom-0 z-10 -mx-4 flex gap-2 border-t bg-card px-4 py-3 md:static md:mx-0 md:justify-end md:border-0 md:p-0">
          <Button type="button" variant="outline" className="tap flex-1 md:flex-none" onClick={() => setDraft(null)}>{s.back}</Button>
          <Button type="submit" className="tap flex-1 md:flex-none">{s.save}</Button>
        </div>
      </form>
    );
  }

  const username = studentUsername(st, db.users);
  const details: Array<[string, ReactNode]> = [
    [s.username, <CopyUsername key="u" value={username} />],
    ...(st.password && showPassword ? ([[s.password, <CopyUsername key="p" value={st.password} label={s.password} />]] as Array<[string, ReactNode]>) : []),
    [s.christianName, st.christianName],
    [s.gender, s[st.gender]],
    [s.class, db.classes.find((c) => c.id === st.classId)?.name ?? t.dashboard.noClass],
    [s.birthDate, <DateText key="b" iso={st.birthDate} />],
    [s.phone, st.phone],
    [s.address, st.address],
    [s.guardianName, st.guardianName],
    [s.guardianPhone, st.guardianPhone],
    [s.guardianRelation, st.guardianRelation],
    [s.photoConsent, st.photoConsent ? s.yes : s.no],
    [s.notes, st.notes],
  ];

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <UserAvatar user={st} className="h-20 w-20 text-2xl" />
        <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs text-navy">{st.code}</span>
        <StatusBadge status={st.status} label={t.status[st.status]} />
        {edit && (
          <Button
            size="sm"
            variant="outline"
            className="tap ml-auto gap-1.5"
            onClick={() => {
              setDraft({ ...st, username: studentUsername(st, db.users) });
              setStatus(st.status === "archived" || st.status === "withdrawn" ? "inactive" : st.status);
            }}
          >
            <Pencil className="h-4 w-4" />
            {s.edit}
          </Button>
        )}
      </div>

      <ScrollableStrip role="tablist" label={t.membershipLeadership.title}>
        {(Object.keys(t.membershipLeadership.profileTabs) as Array<keyof typeof t.membershipLeadership.profileTabs>).filter((key) => key !== "leadership" || canViewLeadership).map((key) => (
          <Button variant="outline" key={key} type="button" role="tab" aria-selected={activeProfileTab === key} onClick={() => setProfileTab(key)}
            className={`tap min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${activeProfileTab === key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-navy"}`}>
            {t.membershipLeadership.profileTabs[key]}
          </Button>
        ))}
      </ScrollableStrip>

      <div role="tabpanel" className="min-w-0 space-y-5">
        {activeProfileTab === "personal" && <>
          <StudentAccount id={id} embedded={embedded} readOnly={!edit} />
          <Block title={s.profile} embedded={embedded}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {details.map(([label, value]) => (
                <div className="min-w-0" key={label}>
                  <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
                  <dd className="break-words text-sm text-navy">{value || s.empty}</dd>
                </div>
              ))}
            </dl>
          </Block>
          {user?.role !== "membership_head" && <Block title={s.contributions} embedded={embedded}>
            <div className="space-y-2">
              {db.contributions.some((c) => c.studentId === id) ? db.contributions.filter((c) => c.studentId === id).map((c) => (
                <article key={c.id} className="flex flex-wrap justify-between gap-2 rounded-xl border p-3 text-sm">
                  <span>{s.period}: {formatEthiopianMonth(c.period)}</span><span className="font-semibold text-navy">{formatETB(c.amount)}</span><DateText iso={c.paidDate} />
                </article>
              )) : <p className="text-sm text-muted-foreground">{s.empty}</p>}
            </div>
          </Block>}
        </>}

        {activeProfileTab === "membership" && <Block title={t.membershipLeadership.profileTabs.membership} embedded={embedded}>
          <div className="space-y-2">
            {db.membershipEnrollments.filter((row) => row.studentId === id && row.tenant_id === (db.tenantId ?? "school-baja")).map((row) => (
              <article key={row.id} className="grid gap-1 rounded-xl border p-3 text-sm sm:grid-cols-4">
                <span>{db.academicYears.find((year) => year.id === row.academicYearId)?.name ?? s.empty}</span>
                <span>{db.classes.find((classRow) => classRow.id === row.classId)?.name ?? s.empty}</span>
                <span><DateText iso={row.enrollmentDate} /></span>
                <StatusBadge status={row.status} label={t.status[row.status]} />
              </article>
            ))}
            {db.membershipEvents.filter((event) => event.studentId === id && event.tenant_id === (db.tenantId ?? "school-baja")).sort((a, b) => b.date.localeCompare(a.date)).map((event) => (
              <article key={event.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <span>{event.type === "archived" ? t.membershipLeadership.archived : event.type === "reactivated" ? t.membershipLeadership.reactivated : event.type === "registered" ? t.membershipLeadership.registration : t.membershipLeadership.status}</span>
                <DateText iso={event.date} /><span className="text-muted-foreground">{event.reason || s.empty}</span>
              </article>
            ))}
            {!db.membershipEnrollments.some((row) => row.studentId === id && row.tenant_id === (db.tenantId ?? "school-baja")) && !db.membershipEvents.some((event) => event.studentId === id && event.tenant_id === (db.tenantId ?? "school-baja")) && <p className="text-sm text-muted-foreground">{s.empty}</p>}
          </div>
        </Block>}

        {activeProfileTab === "leadership" && canViewLeadership && <Block title={t.membershipLeadership.profileTabs.leadership} embedded={embedded}>
          <div className="space-y-2">
            {db.leadershipAssignments.filter((row) => row.studentId === id && row.tenant_id === (db.tenantId ?? "school-baja")).sort((a, b) => b.startDate.localeCompare(a.startDate)).map((row) => (
              <article key={row.id} className="grid gap-1 rounded-xl border p-3 text-sm sm:grid-cols-4">
                <span>{db.departments.find((department) => department.id === row.departmentId)?.name ?? s.empty}</span>
                <span>{db.leadershipPositions.find((position) => position.id === row.positionId && position.tenant_id === row.tenant_id)?.name ?? s.empty}</span>
                <span><DateText iso={row.startDate} />{row.endDate ? <> – <DateText iso={row.endDate} /></> : ""}</span>
                <StatusBadge status={row.status} label={t.membershipLeadership.assignmentStatuses[row.status]} />
              </article>
            ))}
            {!db.leadershipAssignments.some((row) => row.studentId === id && row.tenant_id === (db.tenantId ?? "school-baja")) && <p className="text-sm text-muted-foreground">{s.empty}</p>}
          </div>
        </Block>}

        {activeProfileTab === "attendance" && <Block title={s.attendance} embedded={embedded}>
          <dl className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-4">
            {([[s.present, summary.present], [s.absent, summary.absent], [s.late, summary.late], [s.percent, `${Math.round(summary.percent)}%`]] as const).map(([label, n]) => (
              <div key={label} className="rounded-xl bg-muted p-2.5 text-center"><dt className="truncate text-[11px] text-muted-foreground">{label}</dt><dd className="font-display text-lg font-bold text-navy">{n}</dd></div>
            ))}
          </dl>
          <ul className="mt-3 space-y-2">
            {db.attendanceSessions.filter((session) => session.records.some((record) => record.studentId === id)).sort((a, b) => b.date.localeCompare(a.date)).map((session) => {
              const record = session.records.find((item) => item.studentId === id);
              return <li key={session.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border p-3 text-sm"><CalendarCheck className="h-4 w-4 shrink-0 text-brand-deep" /><DateText iso={session.date} /><span className="text-muted-foreground">{session.sessionName}</span>{record && <StatusBadge className="ml-auto" status={record.status} label={s[record.status]} />}</li>;
            })}
          </ul>
        </Block>}

        {activeProfileTab === "academic" && <Block title={t.membershipLeadership.profileTabs.academic} embedded={embedded}>
          <div className="space-y-2">
            {st.enrollments.length ? st.enrollments.map((enrollment, index) => (
              <article key={`${enrollment.academicYearId}-${index}`} className="grid gap-1 rounded-xl border p-3 text-sm sm:grid-cols-3">
                <span>{db.academicYears.find((year) => year.id === enrollment.academicYearId)?.name ?? s.empty}</span>
                <span>{db.classes.find((classRow) => classRow.id === enrollment.classId)?.name ?? s.empty}</span>
                <span className="text-muted-foreground">{s[enrollment.status]}</span>
              </article>
            )) : <p className="text-sm text-muted-foreground">{s.empty}</p>}
          </div>
        </Block>}

        {activeProfileTab === "documents" && <Block title={t.membershipLeadership.profileTabs.documents} embedded={embedded}>
          <StudentDocuments studentId={st.id} />
        </Block>}
      </div>
    </div>
  );
}
