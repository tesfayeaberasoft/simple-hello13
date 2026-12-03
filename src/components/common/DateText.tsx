import { formatEthDate } from "@/lib/ethiopian-calendar";

/** Shows a stored Gregorian ISO date using the Ethiopian calendar. */
export function DateText({ iso, weekday, short }: { iso: string | null | undefined; weekday?: boolean; short?: boolean }) {
  return <>{iso ? formatEthDate(iso, { ...(weekday ? { weekday } : {}), ...(short ? { short } : {}) }) : "—"}</>;
}

export function useFormatDate() {
  return (iso: string | null | undefined, opts: { weekday?: boolean; short?: boolean } = {}) =>
    iso ? formatEthDate(iso, opts) : "—";
}
