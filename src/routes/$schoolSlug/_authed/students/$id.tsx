import { createFileRoute } from "@tanstack/react-router";
import { StudentProfile } from "@/components/students/StudentProfile";

export const Route = createFileRoute("/$schoolSlug/_authed/students/$id")({
  head: () => ({
    meta: [
      { title: "የተማሪ መገለጫ — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "የተማሪው ዝርዝር መረጃና ክትትል" },
      { property: "og:title", content: "የተማሪ መገለጫ — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "የተማሪው ዝርዝር መረጃና ክትትል" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudentPage,
});

function StudentPage() {
  const { id } = Route.useParams();
  return <StudentProfile id={id} />;
}
