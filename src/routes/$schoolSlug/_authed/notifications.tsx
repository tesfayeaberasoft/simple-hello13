import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/routes/_authenticated/notifications";

export const Route = createFileRoute("/$schoolSlug/_authed/notifications")({
  head: () => ({
    meta: [
      { title: "ማሳወቂያዎች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የእርስዎ ማሳወቂያዎች" },
      { property: "og:title", content: "ማሳወቂያዎች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "የእርስዎ ማሳወቂያዎች" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NotificationsPage,
});
