import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/routes/_authenticated/profile";

export const Route = createFileRoute("/$schoolSlug/_authed/profile")({
  head: () => ({
    meta: [
      { title: "የእኔ መገለጫ — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የግል መረጃዎ" },
      { property: "og:title", content: "የእኔ መገለጫ — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "የግል መረጃዎ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});
