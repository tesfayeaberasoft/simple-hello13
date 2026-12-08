import { ScrollableStrip } from "@/components/common/ScrollableStrip";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowRightLeft, Archive, Download, FileSpreadsheet, KeyRound, Pencil, Plus, Printer, Shield, UserRoundCheck, UsersRound } from "lucide-react";
import { useDb } from "@/stores/db";
import { useCan } from "@/hooks/use-session";
import { t } from "@/i18n";
import { uuid } from "@/lib/format";
import { generateTempPassword } from "@/lib/rules/accounts";
import { downloadCsv } from "@/lib/export";
import { submitOrQueue } from "@/lib/sync-queue";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/common/StatCard";
import { UserAvatar } from "@/components/common/UserAvatar";
import { ConfirmButton } from "@/components/common/ConfirmButton";
import { SafeDialogContent, Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle, safeDialog } from "@/components/common/AdaptiveDialog";
import { TempPassword } from "@/components/admin/TempPassword";
import { Textarea } from "@/components/ui/textarea";
import { Editor, Pick, Records, Text, selectClass } from "@/components/finance/ModuleUi";
import { Field } from "@/components/common/Field";
import { reportWindow, type ReportPayload, type ReportPeriod } from "@/lib/rules/reports";
import { reportBlob, deliverReport } from "@/lib/report-export";
import { ReportPrint } from "@/components/reports/ReportPrint";
import { formatEthDate, isoToEth, todayIso } from "@/lib/ethiopian-calendar";

const ml = t.membershipLeadership;
const today = todayIso;
type View = "archived" | "history" | "leaders" | "policies" | "reports";
type AssignmentForm = {
  studentId: string;
  departmentId: string;
  positionId: string;
  startDate: string;
  expectedEndDate: string;
  appointmentMethod: "election" | "appointment" | "rotation";
  approvedBy: string;
  notes: string;
};
type TransferForm = Omit<AssignmentForm, "studentId" | "startDate"> & { id: string; transferDate: string; studentId: string };
type LeaderAction = "status" | "password" | "edit" | "transfer" | "end";

/**
 * `departmentId` embeds the leadership list scoped to one department (used by ክፍሎች/መምሪያዎች),
 * reusing the same assign modal and detail/end workflow so both pages share one record set.
 */
export function MembershipLifecycle({ mode = "membership", departmentId, addLabel }: { mode?: "membership" | "leadership"; departmentId?: string; addLabel?: string }) {
  const tenantId = useDb((state) => state.tenantId);
  const schoolName = useDb((state) => state.settings.schoolName);
  const students = useDb((state) => state.students);
  const users = useDb((state) => state.users);
  const classes = useDb((state) => state.classes);
  const years = useDb((state) => state.academicYears);
  const departments = useDb((state) => state.departments);
  const enrollments = useDb((state) => state.membershipEnrollments);
  const events = useDb((state) => state.membershipEvents);
  const positions = useDb((state) => state.leadershipPositions);
  const policies = useDb((state) => state.leadershipPolicies);
  const assignments = useDb((state) => state.leadershipAssignments);
  const canManageMembership = useCan("membership.manage");
  const canViewLeadership = useCan("leadership.view");
  const canManageLeadership = useCan("leadership.manage");
  const [view, setView] = useState<View>(mode === "membership" ? "archived" : "leaders");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod | "custom">("annual");
  const [reportYear, setReportYear] = useState(isoToEth(today()).year);
  const [reportSegment, setReportSegment] = useState(1);
  const [printing, setPrinting] = useState<ReportPayload | null>(null);
  const closePrint = useCallback(() => setPrinting(null), []);
  const [archive, setArchive] = useState<{ eventId: string; studentId: string; date: string; reason: string; approvedBy: string; notes: string } | null>(null);
  const [reactivation, setReactivation] = useState<{ eventId: string; enrollmentId: string; studentId: string; date: string; academicYearId: string; classId: string; reason: string; restoreAccount: boolean } | null>(null);
  const [leader, setLeader] = useState<AssignmentForm | null>(null);
  const [transfer, setTransfer] = useState<TransferForm | null>(null);
  const [ending, setEnding] = useState<{ id: string; endDate: string; status: "completed" | "removed"; reason: string; approvedBy: string; notes: string } | null>(null);
  const [leaderDetailId, setLeaderDetailId] = useState<string | null>(null);
  const [leaderAction, setLeaderAction] = useState<LeaderAction | null>(null);
  const [accountAction, setAccountAction] = useState<{ studentId: string; active: boolean; reason: string } | null>(null);
  const [leaderEdit, setLeaderEdit] = useState<{ studentId: string; fullName: string; phone: string; email: string } | null>(null);
  const [resetPassword, setResetPassword] = useState<{ studentId: string; value: string } | null>(null);
  const [positionForm, setPositionForm] = useState<{ id: string; departmentId: string; name: string; active: boolean; studentRequired: boolean } | null>(null);
  const [policyDraft, setPolicyDraft] = useState<{ allowMultipleAssignments: boolean; maxActiveAssignments: string; allowSameDepartmentMultiple: boolean } | null>(null);

  const scopeId = tenantId ?? "school-baja";
  const scopedStudents = useMemo(() => students.filter((student) => student.tenantId === scopeId), [students, scopeId]);
  const scopedEnrollments = useMemo(() => enrollments.filter((row) => row.tenant_id === scopeId), [enrollments, scopeId]);
  const scopedEvents = useMemo(() => events.filter((row) => row.tenant_id === scopeId), [events, scopeId]);
  const scopedPositions = useMemo(() => positions.filter((row) => row.tenant_id === scopeId), [positions, scopeId]);
  const scopedAssignments = useMemo(() => assignments.filter((row) => row.tenant_id === scopeId), [assignments, scopeId]);
  const scopedPolicy = policies.find((row) => row.tenant_id === scopeId && row.isActive);
  const inDepartment = (row: { departmentId: string }) => !departmentId || row.departmentId === departmentId;
  const activeLeaders = scopedAssignments.filter((row) => row.status === "active" && inDepartment(row));
  const detailAssignment = scopedAssignments.find((row) => row.id === leaderDetailId);
  const detailStudent = detailAssignment && scopedStudents.find((student) => student.id === detailAssignment.studentId);
  const detailAccount = detailStudent && users.find((user) =>
    user.studentId === detailStudent.id && user.tenantId === scopeId,
  );
  const nameOf = (id: string) => scopedStudents.find((student) => student.id === id)?.fullName ?? "—";
  const codeOf = (id: string) => scopedStudents.find((student) => student.id === id)?.code ?? "—";
  const deptOf = (id: string) => departments.find((department) =>
    department.id === id && (!department.tenant_id || department.tenant_id === scopeId),
  )?.name ?? "—";
  const positionOf = (id: string) => scopedPositions.find((position) => position.id === id)?.name ?? "—";
  const yearOf = (id: string) => years.find((row) => row.id === id)?.name ?? id;
  const assignmentStatus = (status: string) => status === "active" ? ml.active : status === "completed" ? ml.completed : status === "transferred" ? ml.transfer : ml.endReasons.removed;
  const displayDate = (date: string | null | undefined) => date ? formatEthDate(date) : "—";
  const archived = scopedStudents.filter((student) =>
    (student.status === "archived" || student.status === "withdrawn") &&
    (!search.trim() || `${student.fullName} ${student.code}`.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const dateIncluded = (date: string) => (!from || date >= from) && (!to || date <= to);
  const visibleEvents = scopedEvents.filter((row) => dateIncluded(row.date));
  const reportWindowResult = reportPeriod === "custom" ? null : reportWindow(reportPeriod, reportYear, reportSegment, "ethiopian");
  const reportRange = reportPeriod === "custom"
    ? (from && to && from <= to ? { from, to, label: ml.periods.custom } : null)
    : reportWindowResult ? { ...reportWindowResult, label: ml.periods[reportPeriod] } : null;
  const inReportRange = (date: string) => !!reportRange && date >= reportRange.from && date <= reportRange.to;
  const reportEvents = scopedEvents.filter((event) => inReportRange(event.date));
  const reportAssignments = scopedAssignments.filter((assignment) =>
    !!reportRange && assignment.startDate <= reportRange.to && (assignment.endDate ?? reportRange.to) >= reportRange.from,
  );
  const activeStudents = scopedStudents.filter((student) =>
    student.status === "active" && scopedEnrollments.some((enrollment) => enrollment.studentId === student.id && enrollment.status === "active"),
  );
  const activeDepartments = departments.filter((department) => !department.tenant_id || department.tenant_id === scopeId);

  const savedNotice = (queued: boolean, immediate: string) => toast.success(queued ? ml.queued : immediate);
  const saveArchive = async () => {
    if (!archive) return;
    if (!canManageMembership) { toast.error(t.toast.noPermission); return; }
    const result = await submitOrQueue({ kind: "member_archive", data: archive }, ml.exit);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, ml.archived);
    setArchive(null);
  };
  const saveReactivation = async () => {
    if (!reactivation) return;
    if (!canManageMembership) { toast.error(t.toast.noPermission); return; }
    const result = await submitOrQueue({ kind: "member_reactivate", data: reactivation }, ml.reactivate);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, ml.reactivated);
    setReactivation(null);
  };
  const saveLeader = async () => {
    if (!leader) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    const result = await submitOrQueue({ kind: "leadership_assign", data: {
      id: uuid(),
      ...leader,
      ...(leader.expectedEndDate ? { expectedEndDate: leader.expectedEndDate } : {}),
    } }, ml.assign);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, t.phase2.membership.saved);
    setLeader(null);
  };
  const saveTransfer = async () => {
    if (!transfer || !transfer.id) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    if (!transfer.departmentId || !transfer.positionId || !transfer.transferDate) { toast.error(t.validation.invalid); return; }
    const result = await submitOrQueue({ kind: "leadership_transfer", data: {
      assignmentId: transfer.id,
      assignment: {
      id: uuid(),
      studentId: transfer.studentId,
      departmentId: transfer.departmentId,
      positionId: transfer.positionId,
      transferDate: transfer.transferDate,
      ...(transfer.expectedEndDate ? { expectedEndDate: transfer.expectedEndDate } : {}),
      appointmentMethod: transfer.appointmentMethod,
      ...(transfer.approvedBy ? { approvedBy: transfer.approvedBy } : {}),
      ...(transfer.notes ? { notes: transfer.notes } : {}),
      },
    } }, ml.transfer);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, ml.transferDone);
    setTransfer(null);
    setLeaderAction(null);
  };
  const saveEnd = async () => {
    if (!ending) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    if (!ending.endDate || !ending.reason.trim()) { toast.error(ml.reasonRequired); return; }
    const { id, ...input } = ending;
    const result = await submitOrQueue({ kind: "leadership_end", data: { assignmentId: id, input } }, ml.endAssignment);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, t.phase2.membership.saved);
    setEnding(null);
    setLeaderAction(null);
  };
  const saveAccountStatus = async () => {
    if (!accountAction) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    if (!accountAction.reason.trim()) { toast.error(ml.reasonRequired); return; }
    const result = await submitOrQueue({
      kind: "leadership_account_status",
      data: { studentId: accountAction.studentId, active: accountAction.active, reason: accountAction.reason.trim() },
    }, accountAction.active ? t.admin.activate : t.admin.deactivate);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, ml.accountSaved);
    setAccountAction(null);
    setLeaderAction(null);
  };
  const saveLeaderProfile = async () => {
    if (!leaderEdit) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    if (!leaderEdit.fullName.trim()) { toast.error(t.validation.invalid); return; }
    const result = await submitOrQueue({
      kind: "leadership_profile_update",
      data: {
        studentId: leaderEdit.studentId,
        fullName: leaderEdit.fullName.trim(),
        phone: leaderEdit.phone.trim(),
        email: leaderEdit.email.trim(),
      },
    }, ml.profileSaved);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, ml.profileSaved);
    setLeaderEdit(null);
    setLeaderAction(null);
  };
  const saveLeaderPassword = async (studentId: string) => {
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    const value = generateTempPassword();
    const result = await submitOrQueue({
      kind: "leadership_password_reset",
      data: { studentId, temporaryPassword: value },
    }, t.admin.resetPassword);
    if (!result.ok) { toast.error(result.error); return; }
    setResetPassword({ studentId, value });
    savedNotice(result.queued, ml.passwordResetDone);
  };
  const savePosition = async () => {
    if (!positionForm) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    const result = await submitOrQueue({ kind: "leadership_position_save", data: positionForm }, ml.addPosition);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, t.phase2.membership.saved);
    setPositionForm(null);
  };
  const savePolicy = async () => {
    if (!policyDraft || !scopedPolicy) return;
    if (!canManageLeadership) { toast.error(t.toast.noPermission); return; }
    const result = await submitOrQueue({ kind: "leadership_policy_save", data: {
      ...scopedPolicy,
      allowMultipleAssignments: policyDraft.allowMultipleAssignments,
      maxActiveAssignments: Number(policyDraft.maxActiveAssignments),
      allowSameDepartmentMultiple: policyDraft.allowSameDepartmentMultiple,
    } }, ml.policies);
    if (!result.ok) { toast.error(result.error); return; }
    savedNotice(result.queued, t.phase2.membership.saved);
    setPolicyDraft(null);
  };

  const downloadMembership = () => downloadCsv("անդամակցության-հաշվետվություն.csv",
    [ml.student, t.phase2.membership.studentId, ml.status, ml.start, ml.end],
    reportEvents.map((event) => [nameOf(event.studentId), codeOf(event.studentId), event.type === "registered" ? ml.registration : event.type === "archived" ? ml.archived : event.type === "reactivated" ? ml.reactivated : ml.status, displayDate(event.date), event.reason]),
  );
  const downloadLeadership = () => downloadCsv("առաջնորդության-հաշվետվություն.csv",
    [ml.student, ml.department, ml.position, ml.start, ml.end, ml.status],
    reportAssignments.map((row) => [nameOf(row.studentId), deptOf(row.departmentId), positionOf(row.positionId), displayDate(row.startDate), displayDate(row.endDate ?? row.expectedEndDate), assignmentStatus(row.status)]),
  );
  const reportPayload = (kind: "membership" | "leadership"): ReportPayload | null => {
    if (!tenantId || !reportRange) return null;
    const membership = kind === "membership";
    const rows = membership
      ? reportEvents.map((event) => [
        nameOf(event.studentId), codeOf(event.studentId),
        event.type === "registered" ? ml.registration : event.type === "archived" ? ml.archived : event.type === "reactivated" ? ml.reactivated : ml.status,
        displayDate(event.date), event.reason || "—",
      ])
      : reportAssignments.map((assignment) => [
        nameOf(assignment.studentId), deptOf(assignment.departmentId), positionOf(assignment.positionId),
        displayDate(assignment.startDate), displayDate(assignment.endDate ?? assignment.expectedEndDate), assignmentStatus(assignment.status),
      ]);
    const archivedCount = reportEvents.filter((event) => event.type === "archived").length;
    const reactivatedCount = reportEvents.filter((event) => event.type === "reactivated").length;
    const activeCount = reportAssignments.filter((assignment) => assignment.status === "active").length;
    return {
      title: membership ? ml.membershipReportTitle : ml.leadershipReportTitle,
      school: schoolName,
      period: reportRange.label,
      from: reportRange.from,
      to: reportRange.to,
      generated: new Date().toISOString(),
      filters: `${ml.reportPeriod}: ${reportRange.label}`,
      dateBasis: ml.reportDateBasis,
      headers: membership
        ? [ml.student, t.phase2.membership.studentId, ml.status, ml.start, ml.reason]
        : [ml.student, ml.department, ml.position, ml.start, ml.end, ml.status],
      rows,
      summary: membership
        ? [{ label: ml.reportSummary, value: rows.length }, { label: ml.archived, value: archivedCount }, { label: ml.reactivated, value: reactivatedCount }]
        : [{ label: ml.reportSummary, value: rows.length }, { label: ml.activeLeaders, value: activeCount }],
    };
  };
  const exportExcel = (kind: "membership" | "leadership") => {
    const payload = reportPayload(kind);
    if (!payload?.rows.length) { toast.error(ml.reportNoRows); return; }
    try {
      const fileName = `${kind === "membership" ? "አባልነት" : "አመራር"}-ሪፖርት-${payload.from}-${payload.to}.xlsx`;
      void deliverReport(reportBlob(payload), fileName)
        .then(() => toast.success(ml.exportExcel))
        .catch(() => toast.error(t.reports.error));
    } catch {
      toast.error(t.reports.error);
    }
  };
  const printReport = (kind: "membership" | "leadership") => {
    const payload = reportPayload(kind);
    if (!payload?.rows.length) { toast.error(ml.reportNoRows); return; }
    setPrinting(payload);
  };
  const setPeriod = (period: ReportPeriod | "custom") => {
    setReportPeriod(period);
    const month = isoToEth(today()).month;
    setReportSegment(period === "monthly" ? month : period === "quarterly" ? Math.min(4, Math.ceil(month / 3)) : period === "semiannual" ? (month <= 6 ? 1 : 2) : 1);
  };
  const periodSegments = reportPeriod === "monthly" ? 13 : reportPeriod === "quarterly" ? 4 : reportPeriod === "semiannual" ? 2 : 1;

  if (mode === "leadership" && !canViewLeadership) {
    return <p role="alert" className="rounded-xl border bg-card p-4 text-sm text-destructive">{t.shell.forbiddenBody}</p>;
  }

  return (
    <section className="space-y-4">
      {!departmentId && <><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {mode === "membership" ? <>
          <StatCard label={ml.tabs.archived} value={scopedStudents.filter((student) => student.status === "archived").length} icon={Archive} />
          <StatCard label={ml.tabs.history} value={scopedEnrollments.length + scopedEvents.length} icon={ArrowRightLeft} />
        </> : <>
          <StatCard label={ml.activeLeaders} value={activeLeaders.length} icon={UserRoundCheck} />
          <StatCard label={ml.positions} value={scopedPositions.filter((position) => position.active).length} icon={UsersRound} />
          <StatCard label={ml.leadershipHistory} value={scopedAssignments.length} icon={ArrowRightLeft} />
        </>}
      </div>
      <ScrollableStrip label={mode === "membership" ? ml.membershipHistory : ml.tabs.leaders}>
        {(mode === "membership" ? ["archived", "history", "reports"] as const : ["leaders", "policies", "reports"] as const).map((key) => (
          <Button variant="outline" key={key} type="button" onClick={() => setView(key)} aria-current={view === key ? "page" : undefined}
            className={`tap min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${view === key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-navy"}`}>
            {key === "policies" ? ml.policies : key === "leaders" ? ml.tabs.leaders : ml.tabs[key]}
          </Button>
        ))}
      </ScrollableStrip></>}

      {mode === "membership" && view === "archived" && (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <input aria-label={ml.searchArchived} className={selectClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={ml.searchArchived} />
            {canManageMembership && <Button className="tap min-h-11" onClick={() => setArchive({ eventId: uuid(), studentId: "", date: today(), reason: "", approvedBy: "", notes: "" })}><Archive className="h-4 w-4" />{ml.exit}</Button>}
          </div>
          <Records headers={[ml.student, t.phase2.membership.studentId, ml.exitDate, ml.reason, t.labels.actions]}
            emptyTitle={ml.noArchived}
            rows={archived.map((student) => {
              const exit = scopedEvents.filter((event) => event.studentId === student.id && event.type === "archived").slice(-1)[0];
              return {
                id: student.id,
                cells: [student.fullName, student.code, displayDate(exit?.date), exit?.reason ?? "—",
                  canManageMembership ? <Button type="button" variant="outline" className="tap min-h-10" onClick={() => setReactivation({
                    eventId: uuid(), enrollmentId: uuid(), studentId: student.id, date: today(), academicYearId: years.find((year) => year.status === "active")?.id ?? "",
                    classId: classes[0]?.id ?? "", reason: "", restoreAccount: true,
                  })}>{ml.reactivate}</Button> : "—"],
              };
            })}
          />
        </div>
      )}

      {mode === "membership" && view === "history" && (
        <Records headers={[ml.student, ml.status, ml.start, ml.end, ml.reason]}
          emptyTitle={ml.noHistory}
          rows={[
            ...scopedEnrollments.filter((row) => dateIncluded(row.enrollmentDate)).map((row) => ({
              id: `enrollment-${row.id}`,
              cells: [nameOf(row.studentId), t.status[row.status], displayDate(row.enrollmentDate), displayDate(row.endDate), yearOf(row.academicYearId)],
            })),
            ...visibleEvents.map((row) => ({
              id: `event-${row.id}`,
              cells: [nameOf(row.studentId), row.type === "registered" ? ml.registration : row.type === "archived" ? ml.archived : row.type === "reactivated" ? ml.reactivated : ml.status, displayDate(row.date), "—", row.reason || "—"],
            })),
          ].sort((a, b) => String(b.cells[2]).localeCompare(String(a.cells[2])))}
        />
      )}

      {mode === "leadership" && view === "leaders" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{ml.eligibleStudent}</p>
            {canManageLeadership && <Button className="tap min-h-11" onClick={() => setLeader({
              studentId: "", departmentId: departmentId ?? activeDepartments[0]?.id ?? "", positionId: "",
              startDate: today(), expectedEndDate: "", appointmentMethod: "appointment", approvedBy: "", notes: "",
            })}><Plus className="h-4 w-4" />{addLabel ?? ml.assign}</Button>}
          </div>
          <Records headers={[ml.student, ml.department, ml.position, ml.start, ml.expectedEndDate]}
            emptyTitle={t.phase2.membership.noRoles}
            rows={activeLeaders.map((row) => ({
              id: row.id,
              onOpen: () => {
                setLeaderDetailId(row.id);
                setTransfer(null);
                setEnding(null);
                setAccountAction(null);
                setLeaderEdit(null);
                setResetPassword(null);
              },
              cells: [
                <span className="font-medium">{nameOf(row.studentId)}</span>, deptOf(row.departmentId), positionOf(row.positionId),
                displayDate(row.startDate), displayDate(row.expectedEndDate),
              ],
            }))}
          />
          <h3 className="pt-3 font-semibold text-navy">{ml.leadershipHistory}</h3>
          <Records headers={[ml.student, ml.department, ml.position, ml.start, ml.end, ml.status]}
            emptyTitle={ml.noHistory}
            rows={scopedAssignments.filter((row) => row.status !== "active" && inDepartment(row)).map((row) => ({
              id: `history-${row.id}`,
              cells: [nameOf(row.studentId), deptOf(row.departmentId), positionOf(row.positionId), displayDate(row.startDate), displayDate(row.endDate), assignmentStatus(row.status)],
            }))}
          />
        </div>
      )}

      {mode === "leadership" && view === "policies" && (
        <div className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-navy">{ml.policies}</h3>
            {canManageLeadership && scopedPolicy && <Button type="button" variant="outline" className="tap min-h-11" onClick={() => setPolicyDraft({
              allowMultipleAssignments: scopedPolicy.allowMultipleAssignments,
              maxActiveAssignments: String(scopedPolicy.maxActiveAssignments),
              allowSameDepartmentMultiple: scopedPolicy.allowSameDepartmentMultiple,
            })}>{t.phase2.membership.edit}</Button>}
          </div>
          {scopedPolicy ? <dl className="grid gap-3 sm:grid-cols-3">
            <Summary label={ml.allowMultiple} value={scopedPolicy.allowMultipleAssignments ? t.status.active : t.status.inactive} />
            <Summary label={ml.maxAssignments} value={String(scopedPolicy.maxActiveAssignments)} />
            <Summary label={ml.allowSameDepartment} value={scopedPolicy.allowSameDepartmentMultiple ? t.status.active : t.status.inactive} />
          </dl> : <p className="text-sm text-muted-foreground">{ml.noHistory}</p>}
          <div className="flex items-center justify-between gap-3 border-t pt-4">
            <h3 className="font-semibold text-navy">{ml.positions}</h3>
            {canManageLeadership && <Button type="button" variant="outline" className="tap min-h-11" onClick={() => setPositionForm({
              id: uuid(), departmentId: activeDepartments[0]?.id ?? "", name: "", active: true, studentRequired: true,
            })}><Plus className="h-4 w-4" />{ml.addPosition}</Button>}
          </div>
          <Records headers={[ml.position, ml.department, ml.eligibleStudent]}
            emptyTitle={ml.positions}
            rows={scopedPositions.map((row) => ({
              id: row.id,
              ...(canManageLeadership ? { onOpen: () => setPositionForm({ ...row }) } : {}),
              cells: [row.name, deptOf(row.departmentId), row.studentRequired ? ml.eligibleStudent : t.status.inactive],
            }))}
          />
        </div>
      )}

      {view === "reports" && (
        <div className="space-y-4">
          <div className="grid min-w-0 gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label={ml.reportPeriod}><select className={selectClass} value={reportPeriod} onChange={(event) => setPeriod(event.target.value as ReportPeriod | "custom")}>
              {Object.entries(ml.periods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></Field>
            {reportPeriod !== "custom" && <>
              <Text label={ml.year} type="number" value={String(reportYear)} onChange={(value) => setReportYear(Number(value))} />
              {reportPeriod !== "annual" && <Field label={reportPeriod === "monthly" ? ml.month : reportPeriod === "quarterly" ? ml.quarter : ml.halfYear}>
                <select className={selectClass} value={String(reportSegment)} onChange={(event) => setReportSegment(Number(event.target.value))}>
                  {Array.from({ length: periodSegments }, (_, index) => <option key={index + 1} value={index + 1}>{String(index + 1)}</option>)}
                </select>
              </Field>}
            </>}
            {reportPeriod === "custom" && <>
              <Text label={ml.reportFrom} type="date" value={from} onChange={setFrom} />
              <Text label={ml.reportTo} type="date" value={to} onChange={setTo} />
            </>}
          </div>
          <p className="text-sm text-muted-foreground" role="status">{reportRange ? `${reportRange.label} · ${displayDate(reportRange.from)} — ${displayDate(reportRange.to)}` : ml.invalidReportRange}</p>
          <div className="grid gap-3 rounded-2xl border bg-card p-4">
            {mode === "membership" && <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="tap min-h-11 whitespace-normal" disabled={!reportRange} onClick={downloadMembership}><Download className="h-4 w-4" />{ml.exportMembership}</Button>
              <Button type="button" variant="outline" className="tap min-h-11 whitespace-normal" disabled={!reportRange} onClick={() => exportExcel("membership")}><FileSpreadsheet className="h-4 w-4" />{ml.exportExcel}</Button>
              <Button type="button" variant="outline" className="tap min-h-11 whitespace-normal" disabled={!reportRange} onClick={() => printReport("membership")}><Printer className="h-4 w-4" />{ml.exportPdf}</Button>
            </div>}
            {mode === "leadership" && <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="tap min-h-11 whitespace-normal" disabled={!reportRange} onClick={downloadLeadership}><Download className="h-4 w-4" />{ml.exportLeadership}</Button>
              <Button type="button" variant="outline" className="tap min-h-11 whitespace-normal" disabled={!reportRange} onClick={() => exportExcel("leadership")}><FileSpreadsheet className="h-4 w-4" />{ml.exportExcel}</Button>
              <Button type="button" variant="outline" className="tap min-h-11 whitespace-normal" disabled={!reportRange} onClick={() => printReport("leadership")}><Printer className="h-4 w-4" />{ml.exportPdf}</Button>
            </div>}
          </div>
          {mode === "membership" && <><h3 className="font-semibold text-navy">{ml.membershipHistory}</h3>
          <Records headers={[ml.student, ml.status, ml.start, ml.reason]} emptyTitle={ml.noHistory}
            rows={reportEvents.map((row) => ({
              id: row.id, cells: [nameOf(row.studentId), row.type === "archived" ? ml.archived : row.type === "reactivated" ? ml.reactivated : ml.registration, displayDate(row.date), row.reason || "—"],
            }))} />
          </>}
        </div>
      )}

      {mode === "membership" && archive && <Editor title={ml.confirmExit} close={() => setArchive(null)} submit={saveArchive} busy={false}>
        <p className="rounded-xl bg-accent p-3 text-sm text-navy">{ml.confirmExitHint}</p>
        <Pick label={ml.student} value={archive.studentId} onChange={(studentId) => setArchive({ ...archive, studentId })} options={scopedStudents.filter((student) => student.status === "active" || student.status === "inactive").map((student) => ({ id: student.id, name: `${student.fullName} (${student.code})` }))} />
        <Text label={ml.exitDate} type="date" value={archive.date} onChange={(date) => setArchive({ ...archive, date })} />
        <Text label={ml.reason} value={archive.reason} onChange={(reason) => setArchive({ ...archive, reason })} required />
        <Text label={ml.approvedBy} value={archive.approvedBy} onChange={(approvedBy) => setArchive({ ...archive, approvedBy })} />
        <Text label={ml.notes} value={archive.notes} onChange={(notes) => setArchive({ ...archive, notes })} />
      </Editor>}

      {mode === "membership" && reactivation && <Editor title={ml.reactivate} close={() => setReactivation(null)} submit={saveReactivation} busy={false}>
        <p className="rounded-xl bg-accent p-3 text-sm text-navy">{ml.createEnrollment}<br />{ml.notAutoRestored}</p>
        <div className="space-y-1"><span className="text-sm font-medium text-navy">{ml.student}</span><p className="min-h-11 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-navy">{nameOf(reactivation.studentId)} ({codeOf(reactivation.studentId)})</p></div>
        <Text label={ml.startDate} type="date" value={reactivation.date} onChange={(date) => setReactivation({ ...reactivation, date })} />
        <Pick label={t.phase2.education.year} value={reactivation.academicYearId} onChange={(academicYearId) => setReactivation({ ...reactivation, academicYearId })} options={years.map((year) => ({ id: year.id, name: year.name }))} />
        <Pick label={t.phase2.education.class} value={reactivation.classId} onChange={(classId) => setReactivation({ ...reactivation, classId })} options={classes.map((row) => ({ id: row.id, name: row.name }))} />
        <Text label={ml.reason} value={reactivation.reason} onChange={(reason) => setReactivation({ ...reactivation, reason })} />
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={reactivation.restoreAccount} onChange={(event) => setReactivation({ ...reactivation, restoreAccount: event.target.checked })} />{ml.accountRestored}</label>
      </Editor>}

      {mode === "leadership" && leader && canManageLeadership && <Editor title={ml.assign} close={() => setLeader(null)} submit={saveLeader} busy={false}>
        <Pick label={ml.student} value={leader.studentId} onChange={(studentId) => setLeader({ ...leader, studentId })} options={activeStudents.map((student) => ({ id: student.id, name: `${student.fullName} (${student.code})` }))} />
        <Pick label={ml.department} value={leader.departmentId} onChange={(departmentId) => setLeader({ ...leader, departmentId, positionId: "" })} options={activeDepartments.map((row) => ({ id: row.id, name: row.name }))} />
        <Pick label={ml.position} value={leader.positionId} onChange={(positionId) => setLeader({ ...leader, positionId })} options={scopedPositions.filter((position) => position.active && position.studentRequired && position.departmentId === leader.departmentId).map((row) => ({ id: row.id, name: row.name }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Text label={ml.startDate} type="date" value={leader.startDate} onChange={(startDate) => setLeader({ ...leader, startDate })} />
          <Text label={ml.expectedEndDate} type="date" value={leader.expectedEndDate} onChange={(expectedEndDate) => setLeader({ ...leader, expectedEndDate })} />
        </div>
        <Field label={ml.appointmentMethod}><select className={selectClass} value={leader.appointmentMethod} onChange={(event) => setLeader({ ...leader, appointmentMethod: event.target.value as AssignmentForm["appointmentMethod"] })}>
          <option value="appointment">{ml.appointmentMethods.appointment}</option><option value="election">{ml.appointmentMethods.election}</option><option value="rotation">{ml.appointmentMethods.rotation}</option>
        </select></Field>
        <Text label={ml.approver} value={leader.approvedBy} onChange={(approvedBy) => setLeader({ ...leader, approvedBy })} />
        <Text label={ml.notes} value={leader.notes} onChange={(notes) => setLeader({ ...leader, notes })} />
      </Editor>}

      {mode === "leadership" && detailAssignment && detailStudent && canViewLeadership && <Dialog open onOpenChange={(open) => {
        if (!open) {
          setLeaderDetailId(null);
          setAccountAction(null);
          setLeaderEdit(null);
          setTransfer(null);
          setEnding(null);
          setResetPassword(null);
        }
      }}>
        <SafeDialogContent
          data-testid="leader-detail-dialog"
          className="mx-auto flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden p-0 sm:max-w-3xl"
          sheetClassName="mx-auto max-h-[90vh] w-[calc(100%-1.5rem)] max-w-3xl"
        >
          <DialogHeader className={`${safeDialog.header} py-6 sm:px-8`}>
            <div className="flex min-w-0 items-center gap-4">
              <UserAvatar user={detailStudent} className="h-20 w-20 sm:h-24 sm:w-24" />
              <div className="min-w-0">
                <DialogTitle className="break-words">{detailStudent.fullName}</DialogTitle>
                <DialogDescription className="break-words">{ml.student} · {detailStudent.code} · {classes.find((row) => row.id === detailStudent.classId)?.name ?? "—"}</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <DialogBody className="space-y-6 py-6 sm:px-8">
            <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              <Summary label={ml.department} value={deptOf(detailAssignment.departmentId)} />
              <Summary label={ml.position} value={positionOf(detailAssignment.positionId)} />
              <Summary label={ml.startDate} value={displayDate(detailAssignment.startDate)} />
              <Summary label={ml.endDate} value={displayDate(detailAssignment.endDate ?? detailAssignment.expectedEndDate)} />
              <Summary label={ml.status} value={assignmentStatus(detailAssignment.status)} />
              <Summary label={t.phase2.membership.studentId} value={detailStudent.code} />
            </dl>

            {canManageLeadership && detailAssignment.status === "active" && <section className="space-y-4 border-t pt-6">
              <h3 className="font-semibold leading-relaxed text-navy">{t.admin.accountActions}</h3>
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Button type="button" variant="outline" className="tap h-auto min-h-12 w-full justify-start gap-2 rounded-xl px-4 py-3 text-left text-sm leading-relaxed whitespace-normal" disabled={!detailAccount}
                  onClick={() => {
                    if (!detailAccount) return;
                    setAccountAction({ studentId: detailStudent.id, active: !detailAccount.active, reason: "" });
                    setLeaderAction("status");
                  }}>
                  <Shield className="h-4 w-4 shrink-0" />{detailAccount?.active ? t.admin.deactivate : t.admin.activate}
                </Button>
                <Button type="button" variant="outline" className="tap h-auto min-h-12 w-full justify-start gap-2 rounded-xl px-4 py-3 text-left text-sm leading-relaxed whitespace-normal"
                  disabled={!detailAccount} onClick={() => {
                    if (!detailAccount) return;
                    setResetPassword(null);
                    setLeaderAction("password");
                  }}>
                  <KeyRound className="h-4 w-4 shrink-0" />{t.admin.resetPassword}
                </Button>
                <Button type="button" variant="outline" className="tap h-auto min-h-12 w-full justify-start gap-2 rounded-xl px-4 py-3 text-left text-sm leading-relaxed whitespace-normal"
                  onClick={() => {
                    setLeaderEdit({ studentId: detailStudent.id, fullName: detailStudent.fullName, phone: detailStudent.phone, email: detailAccount?.email ?? "" });
                    setLeaderAction("edit");
                  }}>
                  <Pencil className="h-4 w-4 shrink-0" />{t.admin.editUser}
                </Button>
                <Button type="button" variant="outline" className="tap h-auto min-h-12 w-full justify-start gap-2 rounded-xl px-4 py-3 text-left text-sm leading-relaxed whitespace-normal" onClick={() => {
                  setTransfer({
                    id: detailAssignment.id, studentId: detailStudent.id,
                    departmentId: activeDepartments[0]?.id ?? "", positionId: "", transferDate: today(),
                    expectedEndDate: "", appointmentMethod: "appointment", approvedBy: "", notes: "",
                  });
                  setEnding(null);
                  setLeaderAction("transfer");
                }}>
                  <ArrowRightLeft className="h-4 w-4 shrink-0" />{ml.transfer}
                </Button>
                <Button type="button" variant="outline" className="tap h-auto min-h-12 w-full justify-start gap-2 rounded-xl px-4 py-3 text-left text-sm leading-relaxed whitespace-normal sm:col-span-2 lg:col-span-1" onClick={() => {
                  setEnding({ id: detailAssignment.id, endDate: today(), status: "completed", reason: "", approvedBy: "", notes: "" });
                  setTransfer(null);
                  setLeaderAction("end");
                }}>
                  <Archive className="h-4 w-4 shrink-0" />{ml.endAssignment}
                </Button>
              </div>
              {!detailAccount && <p className="text-sm text-muted-foreground">{ml.accountMissing}</p>}
            </section>}
          </DialogBody>
          <DialogFooter className={`${safeDialog.footer} sm:px-8`}>
            <Button type="button" variant="outline" className="tap min-h-11 px-6" onClick={() => setLeaderDetailId(null)}>{t.actions.close}</Button>
          </DialogFooter>
        </SafeDialogContent>
        <Dialog open={leaderAction !== null} onOpenChange={(open) => {
          if (!open) {
            setLeaderAction(null);
            setAccountAction(null);
            setLeaderEdit(null);
            setTransfer(null);
            setEnding(null);
            setResetPassword(null);
          }
        }}>
          {leaderAction && <SafeDialogContent
            sizing="form"
            data-testid="leader-action-dialog"
            className="z-[61] mx-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg sm:max-w-2xl"
            overlayClassName="z-[60]"
            sheetClassName="z-[61] mx-auto max-h-[90vh] w-[calc(100%-1.5rem)] max-w-2xl"
          >
            <DialogHeader className={`${safeDialog.header} py-6 sm:px-8`}>
              <DialogTitle>
                {leaderAction === "status" ? (accountAction?.active ? t.admin.activate : t.admin.deactivate)
                  : leaderAction === "password" ? t.admin.resetPassword
                    : leaderAction === "edit" ? t.admin.editUser
                      : leaderAction === "transfer" ? ml.transfer : ml.endAssignment}
              </DialogTitle>
              <DialogDescription>
                {leaderAction === "status" ? (accountAction?.active ? t.admin.activateConfirm : t.admin.suspendConfirm)
                  : leaderAction === "password" ? t.admin.resetConfirm
                    : leaderAction === "end" ? ml.endKeepsMembership
                      : leaderAction === "transfer" ? ml.transfer : t.admin.editUser}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-5 py-6 sm:px-8 [&_input]:min-h-12 [&_select]:min-h-12 [&_textarea]:min-h-28 [&_textarea]:leading-relaxed">
              {leaderAction === "status" && accountAction?.studentId === detailStudent.id && <>
                <Field label={ml.reason}>
                  <Textarea aria-label={ml.reason} value={accountAction.reason} onChange={(event) => setAccountAction({ ...accountAction, reason: event.target.value })} />
                </Field>
                {!accountAction.reason.trim() && <p className="text-sm text-destructive">{ml.reasonRequired}</p>}
              </>}
              {leaderAction === "password" && (resetPassword?.studentId === detailStudent.id
                ? <TempPassword value={resetPassword.value} />
                : <p className="rounded-xl bg-muted p-3 text-sm text-navy">{t.admin.resetConfirm}</p>)}
              {leaderAction === "edit" && leaderEdit?.studentId === detailStudent.id && <>
                <Text label={t.labels.fullName} value={leaderEdit.fullName} onChange={(fullName) => setLeaderEdit({ ...leaderEdit, fullName })} required />
                <Text label={t.labels.phone} value={leaderEdit.phone} onChange={(phone) => setLeaderEdit({ ...leaderEdit, phone })} />
                <Text label={t.labels.email} type="email" value={leaderEdit.email} onChange={(email) => setLeaderEdit({ ...leaderEdit, email })} />
              </>}
              {leaderAction === "transfer" && transfer?.id === detailAssignment.id && <>
                <Pick label={ml.newDepartment} value={transfer.departmentId} onChange={(departmentId) => setTransfer({ ...transfer, departmentId, positionId: "" })} options={activeDepartments.map((row) => ({ id: row.id, name: row.name }))} />
                <Pick label={ml.newPosition} value={transfer.positionId} onChange={(positionId) => setTransfer({ ...transfer, positionId })} options={scopedPositions.filter((position) => position.active && position.studentRequired && position.departmentId === transfer.departmentId).map((row) => ({ id: row.id, name: row.name }))} />
                <Text label={ml.transferDate} type="date" value={transfer.transferDate} onChange={(transferDate) => setTransfer({ ...transfer, transferDate })} />
                <Text label={ml.expectedEndDate} type="date" value={transfer.expectedEndDate} onChange={(expectedEndDate) => setTransfer({ ...transfer, expectedEndDate })} />
                <Field label={ml.appointmentMethod}><select className={selectClass} value={transfer.appointmentMethod} onChange={(event) => setTransfer({ ...transfer, appointmentMethod: event.target.value as TransferForm["appointmentMethod"] })}>
                  <option value="appointment">{ml.appointmentMethods.appointment}</option><option value="election">{ml.appointmentMethods.election}</option><option value="rotation">{ml.appointmentMethods.rotation}</option>
                </select></Field>
                <Text label={ml.approver} value={transfer.approvedBy} onChange={(approvedBy) => setTransfer({ ...transfer, approvedBy })} />
                <Text label={ml.notes} value={transfer.notes} onChange={(notes) => setTransfer({ ...transfer, notes })} />
              </>}
              {leaderAction === "end" && ending?.id === detailAssignment.id && <>
                <Text label={ml.endDate} type="date" value={ending.endDate} onChange={(endDate) => setEnding({ ...ending, endDate })} />
                <Field label={ml.endReason}><select className={selectClass} value={ending.status} onChange={(event) => setEnding({ ...ending, status: event.target.value as "completed" | "removed" })}>
                  <option value="completed">{ml.endReasons.completed}</option><option value="removed">{ml.endReasons.removed}</option>
                </select></Field>
                <Field label={ml.reason}><Textarea aria-label={ml.reason} value={ending.reason} onChange={(event) => setEnding({ ...ending, reason: event.target.value })} /></Field>
                {!ending.reason.trim() && <p className="text-sm text-destructive">{ml.reasonRequired}</p>}
                <Text label={ml.approver} value={ending.approvedBy} onChange={(approvedBy) => setEnding({ ...ending, approvedBy })} />
                <Text label={ml.notes} value={ending.notes} onChange={(notes) => setEnding({ ...ending, notes })} />
              </>}
            </DialogBody>
            <DialogFooter className={`${safeDialog.footer} gap-3 sm:px-8 [&_button]:min-h-11 [&_button]:px-5`}>
              <Button type="button" variant="outline" className="tap" onClick={() => {
                setLeaderAction(null);
                setAccountAction(null);
                setLeaderEdit(null);
                setTransfer(null);
                setEnding(null);
                setResetPassword(null);
              }}>{t.actions.cancel}</Button>
              {leaderAction === "status" && <Button type="button" className="tap" disabled={!accountAction?.reason.trim()} onClick={() => void saveAccountStatus()}>
                {accountAction?.active ? t.admin.activate : t.admin.deactivate}
              </Button>}
              {leaderAction === "password" && !resetPassword && <Button type="button" className="tap" onClick={() => void saveLeaderPassword(detailStudent.id)}>{t.actions.confirm}</Button>}
              {leaderAction === "edit" && <Button type="button" className="tap" disabled={!leaderEdit?.fullName.trim()} onClick={() => void saveLeaderProfile()}>{t.actions.save}</Button>}
              {leaderAction === "transfer" && <Button type="button" className="tap" disabled={!transfer?.departmentId || !transfer.positionId || !transfer.transferDate} onClick={() => void saveTransfer()}>{t.actions.save}</Button>}
              {leaderAction === "end" && <Button type="button" variant="destructive" className="tap" disabled={!ending?.reason.trim() || !ending.endDate} onClick={() => void saveEnd()}>{ml.endAssignment}</Button>}
            </DialogFooter>
          </SafeDialogContent>}
        </Dialog>
      </Dialog>}

      {mode === "leadership" && positionForm && canManageLeadership && <Editor title={ml.addPosition} close={() => setPositionForm(null)} submit={savePosition} busy={false}>
        <Text label={ml.positionName} value={positionForm.name} onChange={(name) => setPositionForm({ ...positionForm, name })} required />
        <Pick label={ml.department} value={positionForm.departmentId} onChange={(departmentId) => setPositionForm({ ...positionForm, departmentId })} options={activeDepartments.map((row) => ({ id: row.id, name: row.name }))} />
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={positionForm.active} onChange={(event) => setPositionForm({ ...positionForm, active: event.target.checked })} />{ml.active}</label>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={positionForm.studentRequired} onChange={(event) => setPositionForm({ ...positionForm, studentRequired: event.target.checked })} />{ml.eligibleStudent}</label>
      </Editor>}

      {mode === "leadership" && policyDraft && scopedPolicy && canManageLeadership && <Editor title={ml.policies} close={() => setPolicyDraft(null)} submit={savePolicy} busy={false}>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={policyDraft.allowMultipleAssignments} onChange={(event) => setPolicyDraft({ ...policyDraft, allowMultipleAssignments: event.target.checked })} />{ml.allowMultiple}</label>
        <Text label={ml.maxAssignments} type="number" min={1} value={policyDraft.maxActiveAssignments} onChange={(maxActiveAssignments) => setPolicyDraft({ ...policyDraft, maxActiveAssignments })} required />
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={policyDraft.allowSameDepartmentMultiple} onChange={(event) => setPolicyDraft({ ...policyDraft, allowSameDepartmentMultiple: event.target.checked })} />{ml.allowSameDepartment}</label>
      </Editor>}
      {printing && <ReportPrint report={printing} done={closePrint} />}
    </section>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl bg-muted/50 p-4"><dt className="text-xs leading-relaxed text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium leading-relaxed text-navy">{value}</dd></div>;
}
