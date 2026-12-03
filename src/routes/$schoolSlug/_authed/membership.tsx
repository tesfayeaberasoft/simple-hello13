import { createFileRoute } from "@tanstack/react-router";
import { MembershipPage } from "@/components/membership/MembershipPage";

export const Route = createFileRoute("/$schoolSlug/_authed/membership")({
  head: () => ({
    meta: [
      { title: "የአባላት ጉዳይ ክፍል" },
      { name: "description", content: "የአባላት ጉዳይ ክፍል" },
      { property: "og:title", content: "የአባላት ጉዳይ ክፍል" },
      { property: "og:description", content: "የአባላት ጉዳይ ክፍል" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MembershipPage,
});
