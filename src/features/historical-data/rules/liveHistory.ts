import type { DbData } from "@/stores/db";
import { departmentKey } from "@/lib/rules/leadership-assignments";
import { moduleForKind } from "@/lib/rules/phase3";
import { normalizeReportDate } from "@/lib/rules/reports";
import { finalScore } from "@/lib/rules/education";
import { academicYearDates } from "@/lib/ethiopian-calendar";
import { academicYearOf } from "./historicalRules";
import type { HistoricalContext, HistoricalDataset, EducationHistoryRecord, StudentHistoryStatus, LeadershipHistoryRecord, DepartmentHistoryRecord } from "../types/historicalData";
import type { FinanceHistoryRecord, AssetHistoryRecord, AttendanceHistoryRecord, ArchiveDocument } from "../types/part2";

export type LiveHistorySource = Pick<DbData, "academicYears" | "classes" | "students" | "teachers" | "lessonSchedules" | "assessments" | "transactions" | "financeCategories"> & Partial<Pick<DbData, "membershipEvents" | "membershipEnrollments" | "leadershipAssignments" | "leadershipPositions" | "roleHolders" | "departments" | "departmentMembers" | "phase3Records" | "devProjects" | "assets" | "assetCategories" | "assetIssues" | "assetMaintenance" | "attendanceSessions">> & { tenantId: string | null; tenantSlug: string | null };

/** Only the active tenant's dataset can be projected; no global-store import or reseeding. */
export function withLiveHistory(raw: HistoricalDataset, ctx: HistoricalContext, source?: LiveHistorySource): HistoricalDataset {
  if (!source || source.tenantId !== ctx.tenantId || source.tenantSlug !== ctx.schoolSlug) return raw;
  const base = { tenantId: ctx.tenantId, schoolSlug: ctx.schoolSlug, isSample: false };
  // Older un-stamped DTOs belong to the validated tenant container; explicit foreign stamps never do.
  const owned = (row: object) => {
    const r = row as { tenant_id?: string; tenantId?: string; schoolSlug?: string };
    return (!r.tenant_id || r.tenant_id === ctx.tenantId) && (!r.tenantId || r.tenantId === ctx.tenantId) && (!r.schoolSlug || r.schoolSlug === ctx.schoolSlug);
  };
  const liveYears = source.academicYears.filter(owned).map(y => ({ ...base, id: y.id, year: academicYearOf(y.startDate), startDate: y.startDate, endDate: y.endDate, status: y.status === "closed" ? "closed" as const : "active" as const }));
  const years = [...raw.academicYears.filter(y => !liveYears.some(l => l.year === y.year)), ...liveYears];
  const attendance: AttendanceHistoryRecord[] = (source.attendanceSessions ?? []).filter(owned).flatMap(session => {
    const date = normalizeReportDate(session.date);
    if (!date) return [];
    const year = liveYears.find(y => y.id === session.academicYearId);
    const cls = source.classes.filter(owned).find(c => c.id === session.classId);
    return session.records.filter(owned).flatMap(record => {
      const student = source.students.filter(owned).find(s => s.tenantId === ctx.tenantId && s.id === record.studentId);
      if (!student) return [];
      const enrollment = (student.enrollments ?? []).find(e => e.academicYearId === session.academicYearId && e.classId === session.classId);
      return [{ ...base, id: `live-${session.id}:${student.id}`, academicYear: year?.year ?? academicYearOf(date), date,
        personId: student.id, personName: student.fullName, personType: "student" as const,
        division: enrollment?.division_id ?? student.division_id ?? "", level: cls?.level ?? "", className: cls?.name ?? "",
        department: session.source === "teacher" ? "education" as const : "membership" as const,
        status: record.status, memberStatus: student.status === "active" ? "active" as const : "inactive" as const }];
    });
  });
  const documents: ArchiveDocument[] = (source.phase3Records ?? []).filter(owned).flatMap(record => {
    if (record.kind !== "document" && record.kind !== "minutes") return [];
    const date = normalizeReportDate(record.date || record.createdAt);
    if (!date) return [];
    const type: ArchiveDocument["type"] = record.kind === "minutes" ? "minutes" : record.category === "letter" || record.category === "report" || record.category === "minutes" ? record.category : "other";
    const versions = [...record.versions, { version: record.version, body: record.body, url: record.url, attachmentKey: record.attachmentKey, createdAt: record.updatedAt, authorId: record.authorId }];
    return [{ ...base, id: `live-${record.id}`, sourceRecordId: record.id, title: record.title, date, type, department: "secretary" as const,
      confidential: record.confidential, status: record.status === "completed" ? "archived" as const : "active" as const,
      versions: versions.map(v => ({ number: v.version, date: normalizeReportDate(v.createdAt) ?? date, authorId: v.authorId, note: "", body: v.body, fileKey: "", fileName: "" })) }];
  });
  // Saved sessions/documents remain selectable even if their year definition was removed or never created.
  for (const year of new Set([...attendance.map(a => a.academicYear), ...documents.map(d => academicYearOf(d.date))])) {
    if (years.some(y => y.year === year)) continue;
    const dates = academicYearDates(year);
    years.push({ ...base, id: `live-record-year-${year}`, year, startDate: dates.startDate, endDate: dates.calendarEndDate, status: "active" });
  }
  const education: EducationHistoryRecord[] = source.classes.filter(owned).flatMap(cls => {
    const year = liveYears.find(y => y.id === cls.academicYearId);
    if (!year) return [];
    const scores = source.assessments.filter(a => a.tenant_id === ctx.tenantId && a.classId === cls.id && a.academicYearId === cls.academicYearId);
    const roster = source.students.filter(s => s.tenantId === ctx.tenantId && (!s.schoolSlug || s.schoolSlug === ctx.schoolSlug) && (s.enrollments ?? []).some(e => e.classId === cls.id && e.academicYearId === cls.academicYearId));
    const lessons = source.lessonSchedules.filter(l => l.tenant_id === ctx.tenantId && l.classId === cls.id && l.academicYearId === cls.academicYearId);
    const teachers = source.teachers.filter(t => t.tenant_id === ctx.tenantId && (t.classIds ?? []).includes(cls.id));
    const subjects = [...new Set([...lessons.map(l => l.subject), ...scores.map(s => s.subject)])];
    const assessments = subjects.flatMap(subject => {
      const marks = scores.filter(s => s.subject === subject);
      // A partial roster must not look like a completed class assessment.
      if (!marks.length || roster.some(s => !marks.some(m => m.studentId === s.id))) return [];
      return [{ name: subject, date: year.endDate, average: marks.reduce((sum, s) => sum + finalScore(s), 0) / marks.length }];
    });
    return [{ ...base, id: `live-${cls.id}`, academicYear: year.year, division: "", level: cls.level, className: cls.name, teacher: teachers.map(t => t.fullName).join("፣ "), subject: subjects.join("፣ "), schedule: cls.schedule, lessonsCovered: 0, assessments, passRate: scores.length ? Math.round(scores.filter(s => finalScore(s) >= 50).length / scores.length * 100) : 0, topStudent: "", promotedCount: roster.filter(s => (s.enrollments ?? []).some(e => e.academicYearId === cls.academicYearId && e.status === "promoted")).length, enrolledCount: roster.length, teacherChanges: [] }];
  });
  const financialYears = new Map((raw.financialYears ?? []).map(y => [y.year, y]));
  const finance: FinanceHistoryRecord[] = source.transactions.filter(owned).filter(tx => ["Income", "Expense"].includes(tx.type) && ["Pending", "Verified"].includes(tx.status)).map(tx => {
    const period = [...financialYears.values()].find(y => tx.date >= y.startDate && tx.date <= y.endDate);
    const year = period?.year ?? academicYearOf(tx.date);
    return { ...base, id: `live-${tx.id}`, financialYear: year, date: tx.date, type: tx.type === "Income" ? "income" : "expense", category: source.financeCategories.find(c => c.id === tx.categoryId)?.name ?? "—", amount: tx.amount, reference: tx.ref, description: tx.description, status: tx.status === "Pending" ? "pending" : "posted", approvedBy: tx.verifiedBy ?? "", approvedAt: tx.verifiedAt ?? "", supportingReference: tx.receiptNo ?? "" };
  });
  const status = (value: string): StudentHistoryStatus => value === "active" || value === "transferred" || value === "graduated" ? value : "inactive";
  const students = source.students.filter(owned).filter(s => s.tenantId === ctx.tenantId).map(s => {
    const enrollments = (s.enrollments ?? []).flatMap(e => {
      const year = liveYears.find(y => y.id === e.academicYearId);
      const cls = source.classes.filter(owned).find(c => c.id === e.classId);
      return year ? [{ academicYear: year.year, division: e.division_id ?? s.division_id ?? "", level: cls?.level ?? "", className: cls?.name ?? "", promoted: e.status === "promoted" }] : [];
    });
    const attendance = liveYears.flatMap(y => {
      const records = (source.attendanceSessions ?? []).filter(owned).filter(a => a.academicYearId === y.id).flatMap(a => a.records.filter(r => r.studentId === s.id));
      return records.length ? [{ academicYear: y.year, present: records.filter(r => r.status !== "absent").length, total: records.length }] : [];
    });
    return { ...base, id: `live-${s.id}`, studentCode: s.code ?? "", fullName: s.fullName ?? "", registrationDate: normalizeReportDate(s.joinDate ?? "") ?? "", status: status(s.status), enrollments, attendance,
      statusChanges: (source.membershipEvents ?? []).filter(owned).flatMap(e => e.studentId === s.id && e.previousStatus && e.newStatus ? [{ date: e.date, from: status(e.previousStatus), to: status(e.newStatus), note: e.reason }] : []), participation: [] };
  });
  const departmentsById = new Map((source.departments ?? []).filter(owned).map(d => [d.id, d]));
  const person = (id: string) => source.students.filter(owned).find(s => s.tenantId === ctx.tenantId && s.id === id);
  const assignments = (source.leadershipAssignments ?? []).filter(owned);
  const leadership: LeadershipHistoryRecord[] = assignments.flatMap(a => {
    const student = person(a.studentId), department = departmentKey(departmentsById.get(a.departmentId));
    const position = (source.leadershipPositions ?? []).filter(owned).find(p => p.id === a.positionId && p.departmentId === a.departmentId);
    if (!student || !department || !position) return [];
    return [{ ...base, id: `live-${a.id}`, personName: student.fullName, position: position.name, department, startDate: a.startDate, endDate: a.endDate ?? null, responsibilities: a.notes ? [a.notes] : [], meetingsAttended: 0, meetingsTotal: 0 }];
  });
  // Canonical lifecycle history supersedes mirrored legacy holders for the same student/department.
  for (const holder of (source.roleHolders ?? []).filter(owned)) {
    if (assignments.some(a => a.studentId === holder.studentId && a.departmentId === holder.departmentId)) continue;
    const student = person(holder.studentId), department = departmentKey(departmentsById.get(holder.departmentId ?? ""));
    if (student && department) leadership.push({ ...base, id: `live-${holder.id}`, personName: student.fullName, position: holder.roleTitle, department, startDate: holder.since, endDate: holder.endDate ?? null, responsibilities: [], meetingsAttended: holder.meetingsAttended, meetingsTotal: holder.meetingsHeld });
  }
  const departments: DepartmentHistoryRecord[] = leadership.map(l => ({ ...base, id: `${l.id}:responsibility`, department: l.department, academicYear: academicYearOf(l.startDate), type: "responsibility", title: l.position, date: l.startDate, participants: 1, summary: l.personName }));
  for (const record of (source.phase3Records ?? []).filter(owned)) {
    const date = normalizeReportDate(record.date || record.createdAt);
    if (!date) continue;
    departments.push({ ...base, id: `live-${record.id}`, department: moduleForKind(record.kind), academicYear: academicYearOf(date), type: record.kind === "meeting" ? "meeting" : record.kind === "program" || record.kind === "practice" ? "program" : record.kind === "minutes" ? "report" : "activity", title: record.title, date, participants: record.participantIds.length, summary: record.body });
  }
  for (const project of (source.devProjects ?? []).filter(owned)) if (normalizeReportDate(project.startDate)) departments.push({ ...base, id: `live-${project.id}`, department: "development", academicYear: academicYearOf(project.startDate), type: "program", title: project.title, date: project.startDate, participants: 0, summary: project.description });
  for (const member of (source.departmentMembers ?? []).filter(owned)) {
    const department = departmentKey(departmentsById.get(member.departmentId));
    if (department && normalizeReportDate(member.joinedDate)) departments.push({ ...base, id: `live-${member.id}`, department, academicYear: academicYearOf(member.joinedDate), type: "responsibility", title: member.roleTitle, date: member.joinedDate, participants: 1, summary: member.name });
  }
  const assets: AssetHistoryRecord[] = (source.assets ?? []).filter(owned).flatMap(asset => {
    const common = { ...base, assetId: asset.id, assetName: asset.name, category: (source.assetCategories ?? []).filter(owned).find(c => c.id === asset.categoryId)?.name ?? "—", department: "assets" as const, holder: "", condition: asset.condition === "poor" ? "damaged" as const : "good" as const, from: "", to: asset.location, note: asset.notes, reference: asset.code };
    const events: AssetHistoryRecord[] = [{ ...common, id: `live-${asset.id}:registered`, date: asset.acquiredDate, event: "registered", quantity: asset.totalQuantity }];
    for (const issue of (source.assetIssues ?? []).filter(owned).filter(i => i.assetId === asset.id)) {
      events.push({ ...common, id: `live-${issue.id}:issue`, date: issue.issueDate, event: "issue", quantity: issue.quantity, holder: issue.recipientName, note: issue.note });
      if (issue.returnDate && issue.returnedQuantity > 0) events.push({ ...common, id: `live-${issue.id}:return`, date: issue.returnDate, event: "return", quantity: issue.returnedQuantity, holder: issue.recipientName, note: issue.note });
      if (issue.returnDate && issue.damagedOnReturn > 0) events.push({ ...common, id: `live-${issue.id}:damaged`, date: issue.returnDate, event: "damaged", quantity: issue.damagedOnReturn, condition: "damaged", holder: issue.recipientName });
      if (issue.returnDate && issue.missingOnReturn > 0) events.push({ ...common, id: `live-${issue.id}:lost`, date: issue.returnDate, event: "lost", quantity: issue.missingOnReturn, condition: "lost", holder: issue.recipientName });
    }
    return events.filter(e => normalizeReportDate(e.date));
  });
  const merge = <T extends { id: string }>(old: T[], live: T[]) => [...old.filter(r => !live.some(l => l.id === r.id)), ...live];
  const trends = years.filter(y => !y.isSample).map(y => {
    const registered = students.filter(s => s.registrationDate && academicYearOf(s.registrationDate) === y.year).length;
    const recorded = attendance.filter(a => a.academicYear === y.year);
    return { ...base, id: `live-trend-${y.id}`, academicYear: y.year, registrations: registered, attendanceRate: recorded.length ? recorded.filter(a => a.status !== "absent").length / recorded.length * 100 : 0,
      income: finance.filter(f => f.financialYear === y.year && f.type === "income" && f.status === "posted").reduce((n, f) => n + f.amount, 0), expense: finance.filter(f => f.financialYear === y.year && f.type === "expense" && f.status === "posted").reduce((n, f) => n + f.amount, 0),
      leadershipChanges: leadership.filter(l => academicYearOf(l.startDate) === y.year).length, departmentActivities: departments.filter(d => d.academicYear === y.year).length };
  });
  return { ...raw, trends: [...raw.trends.filter(r => !trends.some(l => l.academicYear === r.academicYear)), ...trends], academicYears: years, attendance: merge(raw.attendance ?? [], attendance), documents: merge(raw.documents ?? [], documents), students: merge(raw.students, students), leadership: merge(raw.leadership, leadership), departments: merge(raw.departments, departments), assets: merge(raw.assets ?? [], assets), education: [...raw.education.filter(r => !education.some(l => l.academicYear === r.academicYear)), ...education], financialYears: [...financialYears.values()], finance: [...(raw.finance ?? []), ...finance] };
}