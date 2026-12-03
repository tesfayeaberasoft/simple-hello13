import { createFileRoute, Navigate } from "@tanstack/react-router";
import { DashboardPage } from "@/routes/_authenticated/dashboard";
import { useCurrentUser } from "@/hooks/use-session";
import { homeRouteForRole } from "@/lib/rules/tenant-routing";

export const Route = createFileRoute("/$schoolSlug/_authed/dashboard")({
  head: () => ({
    meta: [
      { title: "ዳሽቦርድ — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የእርስዎ ሚና አጠቃላይ እይታ" },
      { property: "og:title", content: "ዳሽቦርድ — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "የእርስዎ ሚና አጠቃላይ እይታ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchoolDashboard,
});

function SchoolDashboard() {
  const { schoolSlug } = Route.useParams();
  const role = useCurrentUser()?.role;
  const home = homeRouteForRole(role);
  // Department heads never see the Chairperson/Teacher dashboard; send them to their own workspace.
  if (home !== "/$schoolSlug/dashboard")
    return <Navigate to={home} params={{ schoolSlug }} replace />;
  return <DashboardPage />;
}
