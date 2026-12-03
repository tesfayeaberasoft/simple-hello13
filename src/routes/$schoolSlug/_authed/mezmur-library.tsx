import { createFileRoute } from "@tanstack/react-router";
import { MezmurLibraryPage } from "@/components/mezmur/MezmurLibraryPage";

export const Route = createFileRoute("/$schoolSlug/_authed/mezmur-library")({
  head: () => ({
    meta: [
      { title: "መዝሙር — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "መዝሙራትና ጥበባትን ፍለጋ፣ አንብብና አዳምጥ" },
      { property: "og:title", content: "መዝሙር — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "መዝሙራትና ጥበባትን ፍለጋ፣ አንብብና አዳምጥ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MezmurLibraryPage,
});
