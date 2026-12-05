import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { Accent } from "@/lib/accent";
import { cn } from "@/lib/utils";

/** Crisp white metric card with an amber icon badge. */
export function StatCard({
  label,
  value,
  icon: Icon,
  accent = "brand",
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  accent?: Accent;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div data-accent={accent} className={cn("card-orange-solid animate-fade-up relative h-full min-w-0 overflow-hidden rounded-lg p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-xs font-medium leading-relaxed text-muted-foreground sm:text-sm">{label}</p>
          <p className="mt-2 break-words font-display text-xl font-bold leading-relaxed text-navy tabular-nums [overflow-wrap:anywhere] sm:text-2xl">{value}</p>
          {hint && <div className="mt-2 break-words text-xs leading-relaxed text-muted-foreground">{hint}</div>}
        </div>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-brand-deep ring-1 ring-border-warm">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-brand opacity-80" aria-hidden />
    </div>
  );
}
