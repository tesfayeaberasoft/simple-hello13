import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { useScopedPath } from "@/hooks/use-scoped-path";
import { t } from "@/i18n";
import type { Phase3Module } from "@/types/phase3";
import { useDepartmentWorkspace } from '@/context/department-workspace';

const c = t.phase2.common;

export type QuickAction = { label: string; icon: LucideIcon; run: () => void };

/** Dashboard quick actions: each opens its modal in place. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <section aria-label={c.quickActions} className="mb-5">
      <h2 className="mb-2 text-sm font-semibold text-navy">{c.quickActions}</h2>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={a.run}
            className="tap press flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-border-warm bg-card px-3 text-left text-sm font-semibold text-navy shadow-xs transition-colors hover:border-primary hover:bg-accent"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <a.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 break-words">{a.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Links from a department dashboard to its single-purpose views (`?tab=`). */
export function SectionLinks({
  to,
  items,
}: {
  to: "/membership" | "/education" | `/${Phase3Module}`;
  items: { tab: string; label: string; hint?: string; icon: LucideIcon }[];
}) {
  const scope = useScopedPath();
  const workspace = useDepartmentWorkspace();
  return (
    <section aria-label={c.sections}>
      <h2 className="mb-2 text-sm font-semibold text-navy">{c.sections}</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((i) => (
          <Link
            key={i.tab}
            to={scope(workspace ? '/department' : to) as never}
            search={{ ...(workspace ? { d: workspace.departmentId } : {}), tab: i.tab } as never}
            className="tap press grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 transition-colors hover:border-border-warm hover:bg-accent"
          >
            <i.icon className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block break-words font-semibold text-navy">{i.label}</span>
              {i.hint && <span className="line-clamp-2 text-xs text-muted-foreground">{i.hint}</span>}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Back link shown above a single-purpose department view. */
export function BackToDashboard({ to }: { to: "/membership" | "/education" | `/${Phase3Module}` }) {
  const scope = useScopedPath();
  const workspace = useDepartmentWorkspace();
  return (
    <Link
      to={scope(workspace ? '/department' : to) as never}
      search={(workspace ? { d: workspace.departmentId } : {}) as never}
      className="tap inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-navy"
    >
      <ArrowLeft className="h-4 w-4" />
      {c.backToDashboard}
    </Link>
  );
}

/** Compact titled card for dashboard overview lists. */
export function OverviewCard({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-card p-4">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="truncate text-sm font-semibold text-navy">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
