import { useMemo } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ETH_MONTHS, daysInEthMonth, ethToIso, isoToEth, todayIso } from "@/lib/ethiopian-calendar";
import { t } from "@/i18n";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Date picker that stores Gregorian ISO "YYYY-MM-DD" while always displaying
 * Ethiopian day, month, and year selectors.
 */
export function DateField({
  value,
  onChange,
  id,
  minYear,
  maxYear,
  optional = false,
}: {
  value: string;
  onChange: (iso: string) => void;
  id?: string;
  minYear?: number;
  maxYear?: number;
  optional?: boolean;
}) {
  const eth = useMemo(() => isoToEth(value || todayIso()), [value]);
  const nowEth = isoToEth(todayIso());
  const lo = minYear ?? nowEth.year - 80;
  const hi = maxYear ?? nowEth.year + 3;

  const set = (patch: Partial<typeof eth>) => {
    const next = { ...eth, ...patch };
    next.day = Math.min(next.day, daysInEthMonth(next.year, next.month));
    onChange(ethToIso(next));
  };
  const years: number[] = [];
  for (let y = hi; y >= lo; y--) years.push(y);
  const days = Array.from({ length: daysInEthMonth(eth.year, eth.month) }, (_, i) => i + 1);

  return (
    <div id={id} role="group" className="flex min-w-0 flex-wrap items-center gap-2" aria-label={t.labels.date}>
      <div className="grid w-full min-w-0 flex-[1_0_100%] grid-cols-[minmax(4rem,0.65fr)_minmax(0,1.4fr)_minmax(5rem,0.9fr)] gap-2">
      <Select value={value ? String(eth.day) : ''} onValueChange={(v) => set({ day: Number(v) })}>
        <SelectTrigger className="h-auto min-h-11 w-full min-w-0 gap-1 rounded-md px-2" aria-label={t.labels.date}>
          <SelectValue placeholder={t.labels.date} />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {days.map((d) => (
            <SelectItem key={d} value={String(d)}>
              {d}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={value ? String(eth.month) : ''} onValueChange={(v) => set({ month: Number(v) })}>
        <SelectTrigger className="h-auto min-h-11 w-full min-w-0 gap-1 rounded-md px-2" aria-label={t.labels.month}>
          <SelectValue placeholder={t.labels.month} />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {ETH_MONTHS.map((m, i) => (
            <SelectItem key={m} value={String(i + 1)}>
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={value ? String(eth.year) : ''} onValueChange={(v) => set({ year: Number(v) })}>
        <SelectTrigger className="h-auto min-h-11 w-full min-w-0 gap-1 rounded-md px-2" aria-label={t.labels.year}>
          <SelectValue placeholder={t.labels.year} />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {years.map((y) => (
            <SelectItem key={y} value={String(y)}>
              {y}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      </div>
      <span className="text-xs text-muted-foreground">{t.labels.ethiopianYear}</span>
      {optional && value && <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={t.actions.clear} title={t.actions.clear} onClick={() => onChange('')}><X className="h-4 w-4" /></Button>}
    </div>
  );
}
