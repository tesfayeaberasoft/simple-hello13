import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { rowOpen } from "@/components/common/clickable";

/** Card surface used by every module for grouped content. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  onOpen,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Makes the whole card clickable (opens its detail modal); inner buttons keep working. */
  onOpen?: () => void;
}) {
  return (
    <section {...(onOpen ? rowOpen(onOpen) : {})} className={cn("card-orange animate-fade-up min-w-0 rounded-lg bg-card text-card-foreground shadow-card", onOpen && "row-click hover:shadow-lift", className)}>
      {(title || actions) && (
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="break-words text-base font-semibold leading-relaxed text-navy">{title}</h2>}
            {description && <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("min-w-0 p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
