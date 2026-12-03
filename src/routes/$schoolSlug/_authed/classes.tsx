import { createFileRoute } from "@tanstack/react-router";
import { ClassesPage } from "@/routes/_authenticated/classes";

export const Route = createFileRoute("/$schoolSlug/_authed/classes")({
  head: () => ({
    meta: [
      { title: "ክፍሎች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "ክፍሎችና የተመደቡ መምህራን" },
      { property: "og:title", content: "ክፍሎች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "ክፍሎችና የተመደቡ መምህራን" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClassesPage,
});
