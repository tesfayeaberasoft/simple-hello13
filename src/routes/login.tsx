import { createFileRoute, redirect } from "@tanstack/react-router";
import { DEFAULT_SCHOOL_NAME, DEFAULT_TENANT_SLUG } from "@/lib/rules/tenant-data";
import { schoolEntryRoute } from "@/lib/rules/tenant-routing";
import { useAuth } from "@/stores/auth";

export const Route = createFileRoute("/login")({
  // Persisted school sessions live in browser storage; redirect cleanly to Baja's tenant login/dashboard.
  ssr: false,
  beforeLoad: () => {
    throw redirect({
      to: schoolEntryRoute(DEFAULT_TENANT_SLUG, useAuth.getState()),
      params: { schoolSlug: DEFAULT_TENANT_SLUG },
      replace: true,
    });
  },
  head: () => ({
    meta: [
      { title: `መግቢያ — ${DEFAULT_SCHOOL_NAME}` },
      { name: "description", content: `ወደ ${DEFAULT_SCHOOL_NAME} አስተዳደር ሥርዓት መግቢያ ገጽ።` },
      { property: "og:title", content: `መግቢያ — ${DEFAULT_SCHOOL_NAME}` },
      { property: "og:description", content: `ወደ ${DEFAULT_SCHOOL_NAME} አስተዳደር ሥርዓት መግቢያ ገጽ።` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});