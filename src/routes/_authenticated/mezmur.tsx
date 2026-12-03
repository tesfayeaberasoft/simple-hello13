import { createFileRoute } from "@tanstack/react-router";
import { MezmurPage } from "@/components/mezmur/MezmurPage";

export const Route = createFileRoute("/_authenticated/mezmur")({
  head: () => ({
    meta: [
      { title: "የመዝሙር ክፍል — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "መዝሙራት፣ ግጥም፣ ልምምድና የድምጽ ማህደር" },
      { property: "og:title", content: "የመዝሙር ክፍል — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "መዝሙራት፣ ግጥም፣ ልምምድና የድምጽ ማህደር" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <MezmurPage />;
}
