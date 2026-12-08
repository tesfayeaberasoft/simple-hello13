import { t } from "@/i18n";

/** Consistent social metadata for each distinct historical-data leaf route. */
export function historyHead(section?: string) {
  const title = section ? `${section} — ${t.history.title}` : `${t.history.title} — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት`;
  const description = section ? `${section}፣ ማጣሪያዎችና ለንባብ ብቻ የሚቀርቡ ዝርዝሮች` : t.history.description;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
