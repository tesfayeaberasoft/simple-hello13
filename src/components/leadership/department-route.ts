import { t } from "@/i18n";

/** `?d=` picks the department, `?tab=` the dashboard section. */
export function departmentDashboardSearch(search: Record<string, unknown>): { d?: string; tab?: string } {
  const d = search["d"], tab = search["tab"];
  return { ...(typeof d === "string" ? { d } : {}), ...(typeof tab === "string" ? { tab } : {}) };
}

export function departmentDashboardHead() {
  const title = `${t.studentLeadership.departmentDashboard} — ${t.appShort}`;
  const description = t.studentLeadership.leadershipHint;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
