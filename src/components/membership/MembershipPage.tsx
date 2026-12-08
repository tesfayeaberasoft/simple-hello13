import { DepartmentReportAction } from '@/components/reports/DepartmentReportAction';
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Archive, BookOpen, Contact, KeyRound, RotateCcw, UserCheck, Pencil, Users, ArrowRightLeft, Plus } from "lucide-react";
import { useDb, type NewStudent } from "@/stores/db";
import { useCan } from "@/hooks/use-session";
import { PageHeader } from "@/components/common/PageHeader";
import { OperationalPeriodNotice } from "@/components/common/OperationalPeriodNotice";
import { StatCard } from "@/components/common/StatCard";
import { StatusBadge } from "@/components/common/StatusBadge";
import { RequirePerm } from "@/components/common/RequirePerm";
import { SearchInput } from "@/components/common/SearchInput";
import { Fab } from "@/components/common/Fab";
import { Button } from "@/components/ui/button";
import { Editor, Pick, Records, Text, selectClass } from "@/components/finance/ModuleUi";
import { StudentFields, newStudent, validStudent, CopyUsername } from "@/components/students/StudentProfile";
import { Field } from "@/components/common/Field";
import { followUpReasons, hasLoginAccount, membershipKpis, studentAttendance } from "@/lib/rules/membership";
import type { Student, StudentStatus } from "@/types/models";
import { t } from "@/i18n";
import { useUrlTab } from "@/hooks/use-url-tab";
import { AttendancePage } from "@/components/attendance/AttendancePage";
import { attendanceForRole } from "@/lib/rules/attendance";

import { BackToDashboard, OverviewCard, QuickActions, SectionLinks } from "@/components/dept/DeptUi";
import { ClipboardCheck } from "lucide-react";
import { MembershipLifecycle } from "@/components/membership/MembershipLifecycle";

const m = t.phase2.membership;
const c = t.phase2.common;
const ml = t.membershipLeadership;
const TABS = ["dashboard", "members", "followUp", "lifecycle"] as const;
const dm = t.phase2.deptNav.membership;
const TITLES = { members: dm.register, followUp: dm.followUp, lifecycle: ml.membershipHistory } as const;
type Tab = (typeof TABS)[number];
const STATUSES: StudentStatus[] = ["active", "inactive", "transferred", "graduated"];
const TONE = { active: "success", inactive: "muted", archived: "muted", transferred: "info", graduated: "gold", withdrawn: "muted" } as const;

export function MembershipPage() {
  return <RequirePerm perm="membership.view"><DepartmentReportAction department="membership" /><Membership /></RequirePerm>;
}

function Membership() {
  const students = useDb((s) => s.students);
  const allSessions = useDb((s) => s.attendanceSessions);
  const sessions = useMemo(() => attendanceForRole(allSessions, "membership_head"), [allSessions]);
  const membershipEvents = useDb((s) => s.membershipEvents);
  const membershipEnrollments = useDb((s) => s.membershipEnrollments);
  const tenantId = useDb((s) => s.tenantId);
  const users = useDb((s) => s.users);
  const classes = useDb((s) => s.classes);
  const manage = useCan("membership.manage");
  const [tab, setTab] = useUrlTab(TABS, "dashboard");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | StudentStatus>("");
  const [editing, setEditing] = useState<{ id?: string; value: NewStudent } | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [loginPick, setLoginPick] = useState<string | null>(null);
  const [attendanceOpen, setAttendanceOpen] = useState(false);

  const kpis = useMemo(() => membershipKpis(students, sessions, []), [students, sessions]);
  const archivedCount = students.filter((student) => student.status === "archived").length;
  const withdrawnCount = students.filter((student) => student.status === "withdrawn").length;
  const reactivatedCount = new Set(membershipEvents.filter((event) => event.tenant_id === (tenantId ?? "school-baja") && event.type === "reactivated").map((event) => event.studentId)).size;
  const activeEnrollmentCount = membershipEnrollments.filter((enrollment) => enrollment.tenant_id === (tenantId ?? "school-baja") && enrollment.status === "active").length;
  const className = (id: string) => classes.find((x) => x.id === id)?.name ?? "—";

  const members = students.filter((s) => s.status !== "archived" && s.status !== "withdrawn" && (!status || s.status === status) && (!q.trim() || `${s.fullName} ${s.code} ${s.christianName}`.toLowerCase().includes(q.trim().toLowerCase())));
  const followUp = students
    .filter((s) => s.status === "active")
    .map((s) => ({ s, a: studentAttendance(sessions, s.id) }))
    .map((x) => ({ ...x, reasons: followUpReasons(x.a) }))
    .filter((x) => x.reasons.length > 0);

  const save = () => {
    if (!editing) return;
    if (!validStudent(editing.value, classes)) { toast.error(t.validation.required); return; }
    if (editing.id) { useDb.getState().updateStudent(editing.id, editing.value); toast.success(m.saved); setEditing(null); return; }
    const res = useDb.getState().registerStudent(editing.value, { withAccount: false });
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(m.saved);
    setEditing(null);
  };

  const openNew = () => setEditing({ value: newStudent() });

  return (
    <div className="pb-24 md:pb-6">
      {tab !== "dashboard" && <BackToDashboard to="/membership" />}
      <PageHeader title={tab === "dashboard" ? dm.home : TITLES[tab]} description={tab === "dashboard" ? m.description : tab === "lifecycle" ? ml.membershipHistory : m.views[tab]} icon={Contact} actions={manage && tab === "members" ? (
        <Button className="tap hidden min-h-11 md:inline-flex" onClick={openNew}><Plus className="h-4 w-4" />{m.register}</Button>
      ) : undefined} />
      <OperationalPeriodNotice />

      {tab === "dashboard" && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={m.total} value={kpis.total} icon={Users} />
            <StatCard label={m.activeInactive} value={`${kpis.active} / ${kpis.inactive}`} icon={UserCheck} />
            <StatCard label={m.transferredGraduated} value={`${kpis.transferred} / ${kpis.graduated}`} icon={ArrowRightLeft} />
            <StatCard label={ml.membershipHistory} value={membershipEvents.length + membershipEnrollments.length} icon={ArrowRightLeft} />
            <StatCard label={m.regular} value={kpis.regular} icon={UserCheck} />
            <StatCard label={m.followUp} value={kpis.followUp} icon={AlertTriangle} className="col-span-2 lg:col-span-3" />
            <StatCard label={m.statuses.archived} value={archivedCount} icon={Archive} />
            <StatCard label={m.statuses.withdrawn} value={withdrawnCount} icon={Archive} />
            <StatCard label={ml.reactivated} value={reactivatedCount} icon={RotateCcw} />
            <StatCard label={ml.profileTabs.academic} value={activeEnrollmentCount} icon={BookOpen} />
          </div>
          {manage && <QuickActions actions={[
            { label: m.quick.register, icon: Plus, run: openNew },
            { label: m.quick.login, icon: KeyRound, run: () => setLoginPick("") },
            { label: m.quick.attendance, icon: ClipboardCheck, run: () => setAttendanceOpen(true) },
          ]} />}
          <div className="mb-5">
            <OverviewCard title={m.recentFollowUp}>
              {followUp.length === 0 ? <p className="text-sm text-muted-foreground">{m.noFollowUp}</p> : (
                <ul className="space-y-2">{followUp.slice(0, 5).map(({ s, reasons }) => (
                  <li key={s.id}><button type="button" onClick={() => setDetail(s.id)} className="tap grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg text-left text-sm hover:bg-accent"><span className="min-w-0 truncate">{s.fullName}</span><span className="max-w-[60%] text-right text-xs text-destructive">{reasons.map((r) => m.reasons[r]).join("፣ ")}</span></button></li>
                ))}</ul>
              )}
            </OverviewCard>
          </div>
          <SectionLinks to="/membership" items={[
            { tab: "members", label: dm.register, hint: m.views.members, icon: Users },
            { tab: "followUp", label: dm.followUp, hint: m.views.followUp, icon: AlertTriangle },
            { tab: "lifecycle", label: ml.membershipHistory, hint: ml.tabs.archived, icon: ArrowRightLeft },
          ]} />
        </>
      )}

      {tab === "members" && (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <SearchInput value={q} onChange={setQ} placeholder={m.search} />
            <select aria-label={m.status} className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as "" | StudentStatus)}>
              <option value="">{c.all}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{m.statuses[s]}</option>)}
            </select>
          </div>
          <Records
            headers={[m.student, m.studentId, m.status, m.login]}
            emptyTitle={m.noMembers}
            rows={members.map((s) => ({
              id: s.id,
              onOpen: () => setDetail(s.id),
              cells: [
                <span className="min-w-0 truncate">{s.fullName}</span>,
                s.code,
                <StatusBadge label={m.statuses[s.status]} tone={TONE[s.status]} />,
                hasLoginAccount(s.id, users) ? m.hasLogin : m.noLogin,
              ],
            }))}
          />
        </>
      )}

      {tab === "followUp" && (
        <Records
          headers={[m.student, m.attendance, m.absences, m.reason]}
          emptyTitle={m.noFollowUp}
          rows={followUp.map(({ s, a, reasons }) => ({
            id: s.id,
            onOpen: () => setDetail(s.id),
            cells: [s.fullName, `${a.rate}%`, `${a.absent} (${m.streak}: ${a.trailingAbsences})`, reasons.map((r) => m.reasons[r]).join("፣ ")],
          }))}
        />
      )}

      {tab === "lifecycle" && <MembershipLifecycle />}

      {manage && tab === "members" && <Fab label={m.register} onClick={openNew} />}

      {attendanceOpen && <AttendancePage quick={{ action: "record", title: m.quick.attendance, onDone: () => setAttendanceOpen(false) }} />}

      {editing && (
        <Editor title={editing.id ? m.edit : m.register} close={() => setEditing(null)} submit={save} busy={false}>
          {!editing.id && <p className="rounded-xl bg-accent p-3 text-sm text-navy">{m.registerHint}</p>}
          <StudentFields value={editing.value} onChange={(value) => setEditing({ ...editing, value })} classes={classes} />
        </Editor>
      )}

      {detail && <MemberDetail id={detail} manage={manage} close={() => setDetail(null)} className={className} onEdit={(s) => { setDetail(null); setEditing({ id: s.id, value: toNew(s) }); }} />}

      {loginPick !== null && (
        <Editor title={m.quick.login} close={() => setLoginPick(null)} submit={() => { if (!loginPick) { toast.error(t.validation.required); return; } setDetail(loginPick); setLoginPick(null); }} busy={false}>
          <p className="rounded-xl bg-accent p-3 text-sm text-navy">{m.createLoginHint}</p>
          {(() => { const opts = students.filter((s) => s.status === "active" && !hasLoginAccount(s.id, users)); return opts.length === 0 ? <p className="text-sm text-muted-foreground">{m.allHaveLogin}</p> : <Pick label={m.pickStudent} value={loginPick} onChange={setLoginPick} options={opts.map((s) => ({ id: s.id, name: `${s.fullName} (${s.code})` }))} />; })()}
        </Editor>
      )}

    </div>
  );
}

function toNew(s: Student): NewStudent {
  const { id: _id, code: _code, enrollments: _e, status: _s, joinDate: _j, ...rest } = s;
  return rest;
}

function MemberDetail({ id, manage, close, className, onEdit }: { id: string; manage: boolean; close: () => void; className: (id: string) => string; onEdit: (s: Student) => void }) {
  const st = useDb((s) => s.students.find((x) => x.id === id));
  const users = useDb((s) => s.users);
  const allSessions = useDb((s) => s.attendanceSessions);
  const sessions = useMemo(() => attendanceForRole(allSessions, "membership_head"), [allSessions]);
  const [username, setUsername] = useState("");
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  if (!st) return null;
  const a = studentAttendance(attendanceForRole(sessions, "membership_head"), st.id);
  const has = hasLoginAccount(st.id, users);
  const createLogin = () => {
    const res = useDb.getState().createStudentLogin(st.id, username.trim() || undefined);
    if (!res.ok) { toast.error(res.error); return; }
    setCreated(res.value);
    toast.success(m.loginCreated);
  };
  return (
    <Editor title={st.fullName} close={close} submit={close} busy={false}>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Item k={m.studentId} v={st.code} />
        <Item k={t.phase2.education.class} v={className(st.classId)} />
        <Item k={m.attendance} v={`${a.rate}%`} />
        <Item k={m.absences} v={`${a.absent}`} />
        <Item k={m.login} v={has ? m.hasLogin : m.noLogin} />
      </dl>
      {manage && (
        <Field label={m.statusChange}>
          <select className={selectClass} value={st.status} onChange={(e) => { useDb.getState().setStudentStatus(st.id, e.target.value as StudentStatus); toast.success(m.saved); }}>
            {STATUSES.map((s) => <option key={s} value={s}>{m.statuses[s]}</option>)}
          </select>
        </Field>
      )}
      {manage && !has && !created && (
        <div className="space-y-3 rounded-2xl border border-border-warm bg-accent/50 p-3">
          <p className="text-sm text-muted-foreground">{m.createLoginHint}</p>
          <Text label={m.usernameOptional} value={username} onChange={setUsername} />
          <Button type="button" className="tap min-h-11 w-full" onClick={createLogin}><KeyRound className="h-4 w-4" />{m.createLogin}</Button>
        </div>
      )}
      {created && (
        <div className="space-y-2 rounded-2xl border border-border-warm bg-accent/50 p-3">
          <p className="text-sm font-semibold text-navy">{m.loginCreated}</p>
          <CopyUsername value={created.username} label={m.username} />
          <p className="break-all font-mono text-base font-bold text-navy">{created.password}</p>
          <p className="text-xs text-muted-foreground">{m.passwordOnce}</p>
        </div>
      )}
      {manage && <Button type="button" variant="outline" className="tap min-h-11 w-full" onClick={() => onEdit(st)}><Pencil className="h-4 w-4" />{m.edit}</Button>}
    </Editor>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return <div className="min-w-0 rounded-xl bg-muted/50 p-2.5"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="truncate font-medium text-navy">{v}</dd></div>;
}
