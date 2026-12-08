import { useNavigate, useRouterState } from "@tanstack/react-router";

/** Page tab mirrored in `?tab=` so department sidebar sections deep-link to it. */
export function useUrlTab<T extends string>(tabs: readonly T[], fallback: T, aliases: Partial<Record<T, string>> = {}): [T, (v: T) => void] {
  const search: Record<string, unknown> = useRouterState({ select: (s) => s.location.search });
  const raw = search["tab"];
  const navigate = useNavigate();
  const decoded = tabs.find(value => aliases[value] === raw) ?? raw;
  const tab = typeof decoded === "string" && (tabs as readonly string[]).includes(decoded) ? (decoded as T) : fallback;
  const setTab = (v: T) => {
    void navigate({ to: ".", search: { ...search, tab: aliases[v] ?? v } as never, replace: true });
  };
  return [tab, setTab];
}
