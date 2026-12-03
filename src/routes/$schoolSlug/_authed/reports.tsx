import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/reports/ReportsPage";

export const Route = createFileRoute("/$schoolSlug/_authed/reports")({
  head: () => ({
    meta: [
      { title: "ሪፖርቶች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የአስተዳደርና የፋይናንስ ሪፖርቶች" },
      { property: "og:title", content: "ሪፖርቶች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "የአስተዳደርና የፋይናንስ ሪፖርቶች" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportsPage,
});
