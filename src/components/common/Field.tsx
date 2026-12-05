import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

/** Label + control + error text, used in every form. */
export function Field({
  label,
  htmlFor,
  error,
  optional,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string | undefined;
  optional?: boolean;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <Label htmlFor={htmlFor} className="block break-words text-sm font-medium leading-relaxed text-navy">
        {label} {optional && <span className="font-normal text-muted-foreground">{t.labels.optional}</span>}
      </Label>
      {children}
      {hint && !error && <p className="break-words text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      {error && <p className="break-words text-xs font-medium leading-relaxed text-destructive">{error}</p>}
    </div>
  );
}
