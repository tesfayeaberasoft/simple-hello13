import { createFileRoute, redirect } from "@tanstack/react-router";
import { DEFAULT_SCHOOL_NAME } from "@/lib/rules/tenant-data";
import { rootRedirectTarget } from "@/lib/rules/tenant-routing";
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";

export const Route = createFileRoute("/")({
  // Session and last-visited school live in localStorage, so decide in the browser before rendering.
  ssr: false,
  beforeLoad: () => {
    const { schools, activeSlug } = useTenant.getState();
    const target = rootRedirectTarget(useAuth.getState(), activeSlug, (slug) =>
      schools.some((s) => s.slug === slug),
    );
    throw redirect({ ...target, replace: true });
  },
  head: () => ({
    meta: [
      { title: `መግቢያ — ${DEFAULT_SCHOOL_NAME} አስተዳደር ሥርዓት` },
      { name: "description", content: `ወደ ${DEFAULT_SCHOOL_NAME} አስተዳደር ሥርዓት ይግቡ፦ ተማሪዎች፣ ክትትል፣ ፋይናንስና ንብረት።` },
      { property: "og:title", content: `${DEFAULT_SCHOOL_NAME} አስተዳደር ሥርዓት` },
      { property: "og:description", content: "እምነት፣ ዕውቀትና አገልግሎት በአንድ ቦታ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
