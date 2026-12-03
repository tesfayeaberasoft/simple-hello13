import { createFileRoute } from "@tanstack/react-router";
import { EducationPage } from "@/components/education/EducationPage";

export const Route = createFileRoute("/$schoolSlug/_authed/education")({
  head: () => ({
    meta: [
      { title: "የትምህርትና ሥልጠና ክፍል" },
      { name: "description", content: "የትምህርትና ሥልጠና ክፍል" },
      { property: "og:title", content: "የትምህርትና ሥልጠና ክፍል" },
      { property: "og:description", content: "የትምህርትና ሥልጠና ክፍል" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EducationPage,
});
