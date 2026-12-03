import { createFileRoute } from "@tanstack/react-router";
import { LeadershipPage } from "@/components/leadership/LeadershipPage";

export const Route = createFileRoute("/$schoolSlug/_authed/leadership")({
  head: () => ({
    meta: [
      { title: "አመራሮች — ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የአመራር ሹመቶችና መመሪያዎች" },
    ],
  }),
  component: LeadershipPage,
});
