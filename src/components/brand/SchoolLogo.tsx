import { useState } from "react";
import { LogoMark } from "./Logo";
import { useBrandingImage } from "@/hooks/use-branding-image";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

export function SchoolLogo({ schoolId = "", reference = "", className }: { schoolId?: string; reference?: string; className?: string }) {
  const url = useBrandingImage(schoolId, "logo_url", reference);
  const [failed, setFailed] = useState("");
  return url && failed !== url
    ? <img src={url} alt={t.tenant.logo} onError={() => setFailed(url)} className={cn("h-10 w-10 shrink-0 object-contain", className)} />
    : <LogoMark className={cn("shrink-0", className)} />;
}