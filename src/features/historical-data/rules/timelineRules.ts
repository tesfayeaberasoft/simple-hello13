/**
 * Part 4 pure rules: chronological timeline and period reports built only from an already
 * scoped HistoricalDataset, so they can never widen tenant or role visibility.
 */
import { t } from "@/i18n";
import { academicYearDates } from "@/lib/ethiopian-calendar";
import { reportWindow, type ReportPeriod, type ReportPayload } from "@/lib/rules/reports";
import type { HistoricalDataset } from "../types/historicalData";

export type TimelineKind = keyof typeof t.history.timeline.kinds;
export interface TimelineEvent { id: string; date: string; kind: TimelineKind; subject: string; detail: string }
export type HistoryReportPeriod = ReportPeriod | "custom";
export interface HistoryReportFilter { period: HistoryReportPeriod; year: number; segment: number; from?: string; to?: string; kind?: TimelineKind }

const tl = t.history.timeline;

export function buildTimeline(data: HistoricalDataset): TimelineEvent[] {
  const out: TimelineEvent[] = [];
  for (const s of data.students) {
    out.push({ id: `${s.id}:reg`, date: s.registrationDate, kind: "registration", subject: s.fullName, detail: `${s.studentCode} · ${tl.registered}` });
    for (const [i, c] of s.statusChanges.entries())
      out.push({ id: `${s.id}:st:${i}`, date: c.date, kind: "status", subject: s.fullName, detail: `${t.history.status[c.from]} → ${t.history.status[c.to]}${c.note ? ` · ${c.note}` : ""}` });
    const sorted = [...s.enrollments].sort((a, b) => a.academicYear - b.academicYear);
    sorted.forEach((e, i) => {
      const prev = sorted[i - 1];
      if (prev && prev.division === e.division && prev.level === e.level && prev.className === e.className) return;
      out.push({ id: `${s.id}:en:${e.academicYear}`, date: academicYearDates(e.academicYear).startDate, kind: "enrollment", subject: s.fullName,
        detail: `${prev ? `${prev.division} / ${prev.level} → ` : ""}${e.division} / ${e.level} · ${e.className}` });
    });
  }
  for (const l of data.leadership) {
    const dept = t.history.department.names[l.department];
    out.push({ id: `${l.id}:start`, date: l.startDate, kind: "leadershipStart", subject: l.personName, detail: `${l.position} · ${dept} · ${tl.assigned}` });
    if (l.endDate) out.push({ id: `${l.id}:end`, date: l.endDate, kind: "leadershipEnd", subject: l.personName, detail: `${l.position} · ${dept} · ${tl.ended}` });
  }
  for (const d of data.departments)
    out.push({ id: `${d.id}:dep`, date: d.date, kind: "department", subject: d.title, detail: `${t.history.department.names[d.department]} · ${d.summary}` });
  return out.filter((e) => /^\d{4}-\d{2}-\d{2}/.test(e.date)).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** Inclusive Gregorian window; custom ranges must be ordered ISO dates. */
export function historyReportWindow(f: HistoryReportFilter): { from: string; to: string; label: string } | null {
  if (f.period === "custom") {
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!f.from || !f.to || !iso.test(f.from) || !iso.test(f.to) || f.from > f.to) return null;
    return { from: f.from, to: f.to, label: t.history.report.custom };
  }
  return reportWindow(f.period, f.year, f.segment, "ethiopian");
}

export function buildHistoryReport(events: TimelineEvent[], f: HistoryReportFilter, school: string, generated: string): ReportPayload | null {
  const w = historyReportWindow(f);
  if (!w) return null;
  const rows = events.filter((e) => e.date.slice(0, 10) >= w.from && e.date.slice(0, 10) <= w.to && (!f.kind || e.kind === f.kind));
  const hd = t.history.report.headers;
  const counts = (Object.keys(tl.kinds) as TimelineKind[]).map((k) => ({ label: tl.kinds[k], value: rows.filter((r) => r.kind === k).length })).filter((c) => c.value > 0);
  return {
    title: t.history.report.title, school, period: w.label, from: w.from, to: w.to, generated: generated.slice(0, 10),
    filters: f.kind ? tl.kinds[f.kind] : t.history.filters.all, dateBasis: t.history.report.dateBasis,
    headers: [hd.date, hd.kind, hd.subject, hd.detail],
    rows: [...rows].reverse().map((r) => [r.date.slice(0, 10), tl.kinds[r.kind], r.subject, r.detail]),
    summary: [{ label: t.history.report.total, value: rows.length }, ...counts],
  };
}
