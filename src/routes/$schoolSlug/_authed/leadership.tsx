import { createFileRoute } from "@tanstack/react-router";
import { LeadershipPage } from "@/components/leadership/LeadershipPage";

export const Route = createFileRoute("/$schoolSlug/_authed/leadership")({
  head: () => ({
    meta: [
      { title: "አመራሮች — ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የአመራር ሹመቶችና መመሪያዎች" },
      { property: "og:title", content: "አመራሮች — ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "የአመራር ሹመቶችና መመሪያዎች" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeadershipPage,
});
