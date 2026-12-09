import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, Building2, GraduationCap, UsersRound, Wallet, ClipboardCheck, Package, Files } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { t } from "@/i18n";
import { useScopedPath } from "@/hooks/use-scoped-path";
import type { NavPath } from "@/components/layout/nav-config";
import { Panel } from "@/components/common/Panel";
import { EmptyState } from "@/components/common/EmptyState";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoricalSummaryCards } from "./HistoricalSummaryCards";
import { HistoricalFilters } from "./HistoricalFilters";
import { filterDataset, yearLabel } from "../rules/historicalRules";
import type { HistoricalFilterState, HistoryCategory } from "../types/historicalData";

const h = t.history;
const categoryIcons = { students: GraduationCap, education: BookOpenCheck, leadership: UsersRound, departments: Building2, finance: Wallet, attendance: ClipboardCheck, assets: Package, documents: Files } as const;

export function HistoricalDashboard() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const scope = useScopedPath();
  return <HistoricalWorkspace active="dashboard" filters={filters} setFilters={setFilters}>{({ data, calendar }) => {
    const filtered = filterDataset(data, filters);
    const trends = filtered.trends.map((row) => ({
      year: yearLabel(row.academicYear, calendar), registrations: row.registrations, attendanceRate: row.attendanceRate,
      leadershipChanges: row.leadershipChanges, departmentActivities: row.departmentActivities,
    }));
    return <>
      <HistoricalFilters value={filters} onChange={setFilters} calendar={calendar} years={data.academicYears.map((row) => row.year)} fields={["academicYear", "dates"]} />
      <HistoricalSummaryCards data={filtered} />
      <Panel title={h.categories}><ul className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(categoryIcons) as (keyof typeof categoryIcons)[]).filter((category) => category === "students" ? filtered.students.length > 0 || data.students.length > 0 : category === "education" ? data.education.length > 0 : category === "leadership" ? data.leadership.length > 0 : category === "departments" ? data.departments.length > 0 : (data[category]?.length ?? 0) > 0).map((category) => {
          const Icon = categoryIcons[category];
          return <li key={category} className="min-w-0"><Link to={scope(`/history/${category}`) as NavPath} className="group flex min-h-24 min-w-0 items-center gap-3 rounded-xl border bg-muted/30 p-4 transition-colors hover:border-brand/40 hover:bg-accent">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-brand-deep"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1 break-words text-sm font-semibold leading-relaxed text-navy">{h.tabs[category]}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden />
          </Link></li>;
        })}
      </ul></Panel>
      <div data-chart-section className="hidden min-w-0 gap-5 md:grid xl:grid-cols-2">
        <Panel title={`${h.trends.title}: ${h.trends.registrations}`}>
          {trends.length ? <div className="h-64 min-w-0" role="img" aria-label={h.trends.registrations}>
            <ResponsiveContainer width="100%" height="100%"><LineChart data={trends} margin={{ top: 12, right: 4, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="year" tick={{ fontSize: 10 }} /><YAxis yAxisId="count" width={48} tick={{ fontSize: 10 }} /><YAxis yAxisId="percent" orientation="right" width={38} domain={[0, 100]} tick={{ fontSize: 10 }} />
              <Tooltip /><Line yAxisId="count" type="monotone" dataKey="registrations" name={h.trends.registrations} stroke="var(--brand)" strokeWidth={2} /><Line yAxisId="percent" type="monotone" dataKey="attendanceRate" name={h.trends.attendance} stroke="var(--success)" strokeWidth={2} />
            </LineChart></ResponsiveContainer>
          </div> : <EmptyState title={h.noMatch} hint={h.noMatchHint} />}
          <ul className="sr-only">{trends.map((row) => <li key={row.year}>{row.year}: {row.registrations}, {row.attendanceRate}%</li>)}</ul>
        </Panel>
        <Panel title={`${h.trends.title}: ${h.trends.departments}`}>
          {trends.length ? <div className="h-64 min-w-0" role="img" aria-label={h.trends.departments}>
            <ResponsiveContainer width="100%" height="100%"><BarChart data={trends} margin={{ top: 12, right: 8, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="year" tick={{ fontSize: 10 }} /><YAxis width={44} tick={{ fontSize: 10 }} /><Tooltip />
              <Bar dataKey="leadershipChanges" name={h.trends.leadership} fill="var(--navy)" radius={[4, 4, 0, 0]} /><Bar dataKey="departmentActivities" name={h.trends.departments} fill="var(--brand)" radius={[4, 4, 0, 0]} />
            </BarChart></ResponsiveContainer>
          </div> : <EmptyState title={h.noMatch} hint={h.noMatchHint} />}
        </Panel>
      </div>
    </>;
  }}</HistoricalWorkspace>;
}
