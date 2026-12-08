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
import { getHistoricalData, EMPTY_HISTORY } from "../services/historicalDataService";
import { canViewHistory, historicalAccess } from "../rules/historicalRules";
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
export function HistoricalWorkspace({ active, filters, setFilters, children }: {
  active: HistoryTab;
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
  const access = historicalAccess(role);
  const allowed = active === "dashboard" || active === "timeline" || active === "report" ? canViewHistory(role) : access.categories.includes(active);
  const inTenant = Boolean(user?.active && tenant?.school && user.tenantId === tenant.school.id && authSlug === tenant.slug);
  const data = inTenant && tenant?.school
    ? getHistoricalData({ tenantId: tenant.school.id, schoolSlug: tenant.slug, role }, changes, live)
    : EMPTY_HISTORY;
  const context = { tenantId: inTenant ? tenant?.school?.id ?? "" : "", schoolSlug: inTenant ? tenant?.slug ?? "" : "", role, userId: inTenant ? user?.id ?? "" : "" };
  const hasRecords = data.academicYears.length + data.students.length + data.education.length + data.leadership.length + data.departments.length + (data.finance?.length ?? 0) + (data.attendance?.length ?? 0) + (data.assets?.length ?? 0) + (data.documents?.length ?? 0) > 0;
  const sample = [...data.academicYears, ...data.students, ...data.education, ...data.leadership, ...data.departments, ...(data.finance ?? []), ...(data.attendance ?? []), ...(data.assets ?? []), ...(data.documents ?? [])].some((row) => row.isSample);
  const calendar = filters.calendar;
  const cachedCount = data.students.length + data.education.length + data.leadership.length + data.departments.length + (data.finance?.length ?? 0) + (data.attendance?.length ?? 0) + (data.assets?.length ?? 0) + (data.documents?.length ?? 0);

  return <div className="min-w-0 space-y-5 pb-24 md:pb-6">
    <PageHeader title={h.title} description={h.description} icon={History} {...(allowed ? { actions: <>
      {sample && <span className="inline-flex min-h-10 items-center rounded-full bg-accent px-3 text-xs font-semibold text-accent-foreground">{h.sampleBadge}</span>}
      <CalendarSelector value={calendar} onChange={(next) => setFilters({ ...filters, calendar: next })} />
    </> } : {})} />
    {!allowed ? <EmptyState title={h.noAccess} icon={ShieldOff} /> : <>
      <HistoricalTabs active={active} categories={access.categories} />
      <HistorySyncStatus cached={cachedCount} calendar={calendar} />
      {sample && <p role="note" className="rounded-xl border border-border-warm bg-accent/60 px-4 py-3 text-sm leading-relaxed text-accent-foreground">{h.sampleNotice}</p>}
      {!hasRecords && !["documents", "closing", "audit"].includes(active) ? <EmptyState title={h.emptyTitle} hint={h.emptyHint} icon={History} /> : children({ data, filters, setFilters, calendar, context })}
    </>}
  </div>;
}

function HistoricalTabs({ active, categories }: { active: HistoryTab; categories: HistoryCategory[] }) {
  const scope = useScopedPath();
  const tabs: HistoryTab[] = ["dashboard", "timeline", "report", ...categories];
  return <nav aria-label={h.categories} className="-mx-3 flex min-w-0 gap-2 overflow-x-auto px-3 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">
    {tabs.map((tab) => {
      const path = tab === "dashboard" ? "/history" : `/history/${tab}`;
      return <Link key={tab} to={scope(path) as NavPath} aria-current={active === tab ? "page" : undefined}
        className={cn("tap min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 py-2.5 text-sm font-medium transition-colors",
          active === tab ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-navy hover:bg-accent")}>
        {h.tabs[tab]}
      </Link>;
    })}
  </nav>;
}
