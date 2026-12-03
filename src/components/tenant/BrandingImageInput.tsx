import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBrandingImage } from "@/hooks/use-branding-image";
import { compressBrandingImage } from "@/lib/branding-images";
import type { BrandingKind } from "@/lib/rules/branding";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export function BrandingImageInput({ schoolId, kind, value, disabled, onChange, onBusy }: {
  schoolId: string; kind: BrandingKind; value: string; disabled: boolean;
  onChange: (value: string) => void; onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useBrandingImage(schoolId, kind, value);
  const label = kind === "logo_url" ? t.tenant.logo : t.tenant.background;
  return <div className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-3">
    <p className="text-sm font-medium text-navy">{label}</p>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="sr-only" aria-label={label} disabled={disabled || busy} onChange={async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      setBusy(true); onBusy(true); setError("");
      try { onChange(await compressBrandingImage(file, kind)); }
      catch (e) { setError(e instanceof Error ? e.message : t.tenant.imageFailed); }
      finally { setBusy(false); onBusy(false); }
    }} />
    <div className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-3", preview && "grid-cols-[auto_minmax(0,1fr)]")}>
      {preview && <img src={preview} alt={label} className={kind === "logo_url" ? "h-16 w-16 shrink-0 rounded-lg border bg-muted object-contain" : "h-16 w-24 shrink-0 rounded-lg border bg-muted object-cover"} />}
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-w-0 px-3" disabled={disabled || busy} onClick={() => input.current?.click()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          {busy ? t.tenant.processingImage : value ? t.tenant.changeImage : t.tenant.chooseImage}
        </Button>
        {value && <Button type="button" variant="ghost" size="icon" className="shrink-0" title={t.tenant.removeImage} aria-label={`${label} — ${t.tenant.removeImage}`} disabled={disabled || busy} onClick={() => { onChange(""); setError(""); }}><Trash2 className="h-4 w-4" /></Button>}
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
