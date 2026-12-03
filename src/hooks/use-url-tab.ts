import { useNavigate, useRouterState } from "@tanstack/react-router";

/** Page tab mirrored in `?tab=` so department sidebar sections deep-link to it. */
export function useUrlTab<T extends string>(tabs: readonly T[], fallback: T): [T, (v: T) => void] {
  const search: Record<string, unknown> = useRouterState({ select: (s) => s.location.search });
  const raw = search["tab"];
  const navigate = useNavigate();
  const tab = typeof raw === "string" && (tabs as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const setTab = (v: T) => {
    void navigate({ to: ".", search: { ...search, tab: v } as never, replace: true });
  };
  return [tab, setTab];
}
