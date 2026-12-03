import { useEffect, useState } from "react";
import { resolveBrandingImage } from "@/lib/branding-images";
import { isDisplayImage, type BrandingKind } from "@/lib/rules/branding";

export function useBrandingImage(schoolId: string, kind: BrandingKind, reference = "") {
  const identity = `${schoolId}|${kind}|${reference}`;
  const [loaded, setLoaded] = useState({ identity: "", url: "" });
  useEffect(() => {
    let current = true;
    void resolveBrandingImage(schoolId, kind, reference).then((url) => {
      if (current) setLoaded({ identity, url });
    }).catch(() => { if (current) setLoaded({ identity, url: "" }); });
    return () => { current = false; };
  }, [schoolId, kind, reference, identity]);
  // Never expose a previous school's result, even for one render while loading.
  return isDisplayImage(reference) ? reference : loaded.identity === identity ? loaded.url : "";
}