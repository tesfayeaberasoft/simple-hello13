import { ScrollableStrip } from "@/components/common/ScrollableStrip";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { History, ShieldOff } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { useDb } from "@/stores/db";
import type { HistoryWriteContext } from "../types/part2";
import { useAuth } from "@/stores/auth";
import { useCurrentUser } from "@/hooks/use-session";
import { useTenantContext } from "@/context/tenant";
import { useScopedPath } from "@/hooks/use-scoped-path";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import type { NavPath } from "@/components/layout/nav-config";
import { CalendarSelector } from "./CalendarSelector";
import { HistorySyncStatus } from "./HistorySyncStatus";
import { useHistorySnapshot } from "../services/useHistorySnapshot";
import { canViewHistory, historicalAccess } from "../rules/historicalRules";
import { useHistoricalDepartments } from "../services/useHistoricalDepartments";
import type { CalendarType, HistoricalDataset, HistoricalFilterState, HistoryCategory, HistoryTab } from "../types/historicalData";

const h = t.history;

export interface HistoricalWorkspaceValue {
  context: HistoryWriteContext;
  data: HistoricalDataset;
  filters: HistoricalFilterState;
  setFilters: (filters: HistoricalFilterState) => void;
  calendar: CalendarType;
}

/** Shared read-only shell: session scope, role guard, calendar, category navigation and empty states. */
export function HistoricalWorkspace({ active, filters, setFilters, children, embedded = false }: {
  active: HistoryTab;
  /** Rendered inside another page (Admin & settings): no page header or history category strip. */
  embedded?: boolean;
  filters: HistoricalFilterState;
  setFilters: (filters: HistoricalFilterState) => void;
  children: (value: HistoricalWorkspaceValue) => ReactNode;
}) {
  const live = useDb();
  const changes = live.historyMutations;
  const user = useCurrentUser();
  const tenant = useTenantContext();
  const authSlug = useAuth((state) => state.tenantSlug);
  const role = user?.role;
  const ownDepartments = useHistoricalDepartments();
  const access = historicalAccess(role, ownDepartments);
  const allowed = active === "dashboard" || active === "timeline" || active === "report" ? canViewHistory(role, ownDepartments) : access.categories.includes(active);
  const inTenant = Boolean(user?.active && tenant?.school && user.tenantId === tenant.school.id && (!user.schoolSlug || user.schoolSlug === tenant.slug) && authSlug === tenant.slug && live.tenantId === tenant.school.id && live.tenantSlug === tenant.slug);
  const context: HistoryWriteContext = { tenantId: inTenant ? tenant?.school?.id ?? "" : "", schoolSlug: inTenant ? tenant?.slug ?? "" : "", role, userId: inTenant ? user?.id ?? "" : "", ...(ownDepartments.length ? { ownDepartments } : {}) };
  const { data, downloadedAt, loading, pending } = useHistorySnapshot(context, changes, live);
  const hasRecords = data.academicYears.length + data.students.length + data.education.length + data.leadership.length + data.departments.length + (data.finance?.length ?? 0) + (data.attendance?.length ?? 0) + (data.assets?.length ?? 0) + (data.documents?.length ?? 0) > 0;
  const sample = [...data.academicYears, ...data.students, ...data.education, ...data.leadership, ...data.departments, ...(data.finance ?? []), ...(data.attendance ?? []), ...(data.assets ?? []), ...(data.documents ?? [])].some((row) => row.isSample);
  const calendar = filters.calendar;
  const cachedCount = data.students.length + data.education.length + data.leadership.length + data.departments.length + (data.finance?.length ?? 0) + (data.attendance?.length ?? 0) + (data.assets?.length ?? 0) + (data.documents?.length ?? 0);

  return <div className="min-w-0 space-y-5 pb-24 md:pb-6">
    {embedded ? allowed && <div className="flex min-w-0 flex-wrap items-center justify-end gap-2"><CalendarSelector value={calendar} onChange={(next) => setFilters({ ...filters, calendar: next })} /></div> : <PageHeader title={h.title} description={h.description} icon={History} {...(allowed ? { actions: <>
      {sample && <span className="inline-flex min-h-10 items-center rounded-full bg-accent px-3 text-xs font-semibold text-accent-foreground">{h.sampleBadge}</span>}
      <CalendarSelector value={calendar} onChange={(next) => setFilters({ ...filters, calendar: next })} />
    </> } : {})} />}
    {!allowed ? <EmptyState title={h.noAccess} icon={ShieldOff} /> : <>
      {!embedded && <HistoricalTabs active={active} categories={access.categories} />}
      <HistorySyncStatus cached={cachedCount} calendar={calendar} downloadedAt={downloadedAt} pending={pending} />
      {sample && <p role="note" className="rounded-xl border border-border-warm bg-accent/60 px-4 py-3 text-sm leading-relaxed text-accent-foreground">{h.sampleNotice}</p>}
      {pending > 0 && <p role="status" className="text-sm text-muted-foreground">{h.sync.pendingNote}</p>}
      {loading ? <p role="status">{h.sync.loading}</p> : !hasRecords && !["documents", "closing", "audit"].includes(active) ? <EmptyState title={h.emptyTitle} hint={downloadedAt ? h.emptyHint : h.sync.unavailable} icon={History} /> : children({ data, filters, setFilters, calendar, context })}
    </>}
  </div>;
}

function HistoricalTabs({ active, categories }: { active: HistoryTab; categories: HistoryCategory[] }) {
  const scope = useScopedPath();
  const tabs: HistoryTab[] = ["dashboard", "timeline", "report", ...categories];
  return <ScrollableStrip label={h.categories}>
    {tabs.map((tab) => {
      const path = tab === "dashboard" ? "/history" : `/history/${tab}`;
      return <Link key={tab} to={scope(path) as NavPath} aria-current={active === tab ? "page" : undefined}
        className={cn("tap min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 py-2.5 text-sm font-medium transition-colors",
          active === tab ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-navy hover:bg-accent")}>
        {h.tabs[tab]}
      </Link>;
    })}
  </ScrollableStrip>;
}
