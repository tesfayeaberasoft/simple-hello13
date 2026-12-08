import { CalendarDays } from "lucide-react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { CalendarType } from "../types/historicalData";

const h = t.history;
export function CalendarSelector({ value, onChange }: { value: CalendarType; onChange: (c: CalendarType) => void }) {
  return <div role="radiogroup" aria-label={h.calendar.label} className="inline-flex min-w-0 flex-wrap items-center gap-1 rounded-xl border bg-card p-1">
    <CalendarDays className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    {(["ethiopian", "gregorian"] as const).map((c) => <Button variant="ghost" key={c} type="button" role="radio" aria-checked={value === c} onClick={() => onChange(c)}
      className={cn("tap min-h-10 rounded-lg px-3 text-sm font-medium transition-colors", value === c ? "bg-brand text-brand-foreground shadow-sm hover:bg-brand hover:text-brand-foreground" : "text-muted-foreground hover:bg-muted")}>
      {h.calendar[c]}
    </Button>)}
  </div>;
}
