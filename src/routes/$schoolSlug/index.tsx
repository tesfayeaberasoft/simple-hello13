import { createFileRoute, redirect } from "@tanstack/react-router";
import { schoolEntryRoute } from "@/lib/rules/tenant-routing";
import { useAuth } from "@/stores/auth";
import { t } from "@/i18n";

export const Route = createFileRoute("/$schoolSlug/")({
  // Persisted school sessions are browser-only; decide before rendering any child UI.
  ssr: false,
  beforeLoad: ({ params }) => {
    throw redirect({
      to: schoolEntryRoute(params.schoolSlug, useAuth.getState()),
      params: { schoolSlug: params.schoolSlug },
      replace: true,
    });
  },
  head: () => ({
    meta: [
      { title: t.tenant.schoolLabel },
      { name: "description", content: t.systemAdmin.title },
      { property: "og:title", content: t.tenant.schoolLabel },
      { property: "og:description", content: t.systemAdmin.title },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});