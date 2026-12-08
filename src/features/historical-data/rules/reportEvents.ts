import { t } from "@/i18n";
import { academicYearDates } from "@/lib/ethiopian-calendar";
import { normalizeReportDate } from "@/lib/rules/reports";
import type { HistoricalDataset } from "../types/historicalData";
import { buildTimeline, type TimelineEvent } from "./timelineRules";

/** Cross-category report rows come exclusively from the authorized history snapshot. */
export function buildHistoryReportEvents(data: HistoricalDataset): TimelineEvent[] {
  const events = buildTimeline(data);
  for (const row of data.education) {
    events.push({ id: `${row.id}:class`, date: academicYearDates(row.academicYear).startDate, kind: "education", subject: row.className,
      detail: `${row.division} / ${row.level} · ${row.teacher} · ${row.subject}` });
    for (const [index, assessment] of row.assessments.entries()) events.push({ id: `${row.id}:assessment:${index}`, date: assessment.date, kind: "education", subject: row.className, detail: `${assessment.name} · ${t.history.education.average}: ${assessment.average}` });
    for (const [index, change] of row.teacherChanges.entries()) events.push({ id: `${row.id}:teacher:${index}`, date: change.date, kind: "education", subject: row.className, detail: `${change.from} → ${change.to}` });
  }
  for (const row of data.finance ?? []) if (row.status === "posted") events.push({ id: `${row.id}:finance`, date: row.date, kind: "finance", subject: row.reference,
    detail: `${t.history.finance[row.type]} · ${row.category} · ${row.amount.toLocaleString("am-ET")} ${t.history.trends.birr} · ${row.description}` });
  for (const row of data.attendance ?? []) events.push({ id: `${row.id}:attendance`, date: row.date, kind: "attendance", subject: row.personName,
    detail: `${t.history.attendance[row.status]} · ${row.className} · ${t.history.department.names[row.department]}` });
  for (const row of data.assets ?? []) events.push({ id: `${row.id}:asset`, date: row.date, kind: "asset", subject: row.assetName,
    detail: `${t.history.asset.events[row.event]} · ${t.history.asset.quantity}: ${row.quantity} · ${row.holder} · ${row.note}` });
  for (const row of data.documents ?? []) events.push({ id: `${row.id}:document`, date: row.date, kind: "document", subject: row.title,
    detail: `${t.history.document.types[row.type]} · ${t.history.department.names[row.department]} · ${row.status === "archived" ? t.history.document.archived : t.history.document.active}` });
  return events.filter(row => normalizeReportDate(row.date)).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}