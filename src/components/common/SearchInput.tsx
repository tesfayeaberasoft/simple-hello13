import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

/** Search box; pair with `matchesAny` from `@/lib/amharic-search` for Ge'ez-aware matching. */
export function SearchInput({
  value,
  onChange,
  placeholder = t.labels.searchPlaceholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full min-w-0 sm:max-w-sm", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={t.actions.search}
        className="h-12 rounded-md bg-card pl-10 pr-11"
      />
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onChange("")}
          aria-label={t.actions.clear}
          className="absolute right-1 top-1/2 h-10 w-10 -translate-y-1/2 rounded-md text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
