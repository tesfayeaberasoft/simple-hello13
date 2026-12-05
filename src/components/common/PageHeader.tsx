import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ACCENT, type Accent } from "@/lib/accent";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  icon: Icon,
  accent = "brand",
  actions,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  accent?: Accent;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex min-w-0 flex-col gap-4 animate-fade-up sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span data-accent={accent} className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl ring-1 ring-border-warm", ACCENT.brand.soft, "text-brand-deep")}>
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="break-words text-xl font-bold leading-relaxed sm:text-2xl">{title}</h1>
          {description && <p className="mt-1 max-w-prose break-words text-sm leading-relaxed text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:min-w-0 [&>*]:max-w-full [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </div>
  );
}
