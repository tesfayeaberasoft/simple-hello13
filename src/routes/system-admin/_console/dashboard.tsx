import { Link, createFileRoute } from "@tanstack/react-router";
import { useTenant } from "@/stores/tenant";
import { StatusBadge } from "@/components/common/StatusBadge";
import { t } from "@/i18n";

export const Route = createFileRoute("/system-admin/_console/dashboard")({
  head: () => ({
    meta: [
      { title: "የመድረክ ዳሽቦርድ — SSMS" },
      { name: "description", content: "የሁሉም ሰንበት ትምህርት ቤቶች አጠቃላይ እይታ" },
      { property: "og:title", content: "የመድረክ ዳሽቦርድ — SSMS" },
      { property: "og:description", content: "የሁሉም ሰንበት ትምህርት ቤቶች አጠቃላይ እይታ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlatformDashboard,
});

function PlatformDashboard() {
  const s = t.systemAdmin;
  const schools = useTenant((x) => x.schools);
  const active = schools.filter((x) => x.status === "active").length;
  const stats = [
    { label: s.totalSchools, value: schools.length, tone: "text-navy" },
    { label: s.activeSchools, value: active, tone: "text-success" },
    { label: s.suspendedSchools, value: schools.length - active, tone: "text-brand" },
  ];
  const recent = [...schools].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{s.welcome}</h1>
        <p className="text-sm text-muted-foreground">{s.overview}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((x) => (
          <div key={x.label} className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
            <p className="text-sm text-muted-foreground">{x.label}</p>
            <p className={`mt-1 text-3xl font-bold ${x.tone}`}>{x.value}</p>
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-navy">{s.recentSchools}</h2>
          <Link to="/system-admin/schools" className="text-sm font-medium text-brand">{s.viewAll}</Link>
        </div>
        <ul className="divide-y">
          {recent.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{x.schoolName}</p>
                <p className="text-xs text-muted-foreground">/{x.slug} · {x.location}</p>
              </div>
              <StatusBadge label={x.status === "active" ? t.tenant.statusActive : t.tenant.statusSuspended} tone={x.status === "active" ? "success" : "danger"} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
