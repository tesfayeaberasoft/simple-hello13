import { createFileRoute } from "@tanstack/react-router";
import { useTenantContext } from "@/context/tenant";
import { LoginForm } from "@/components/auth/LoginForm";
import { t } from "@/i18n";

export const Route = createFileRoute("/$schoolSlug/login")({
  head: () => ({
    meta: [
      { title: "መግቢያ — የሰንበት ትምህርት ቤት አስተዳደር" },
      { name: "description", content: "የሰንበት ትምህርት ቤት መግቢያ ገጽ" },
      { property: "og:title", content: "መግቢያ — የሰንበት ትምህርት ቤት አስተዳደር" },
      { property: "og:description", content: "የሰንበት ትምህርት ቤት መግቢያ ገጽ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TenantLoginPage,
});

export function TenantLoginPage() {
  const { schoolSlug } = Route.useParams();
  const school = useTenantContext()?.school;

  if (!school) {
    return (
      <div className="grid min-h-screen place-items-center bg-hero p-4">
        <div className="max-w-md rounded-xl border border-black/10 bg-white p-6 text-center shadow-lift">
          <h2 className="text-lg font-bold text-navy">{t.tenant.schoolNotFound}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{schoolSlug}</p>
        </div>
      </div>
    );
  }

  return (
    <LoginForm
      schoolName={school.schoolName}
      location={school.location}
      slug={school.slug}
      suspended={school.status === "suspended"}
      schoolId={school.id}
      logoUrl={school.logo_url ?? ""}
      loginBgUrl={school.login_bg_url ?? ""}
    />
  );
}
