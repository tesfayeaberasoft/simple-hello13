import { useSyncExternalStore } from "react";

/** Tailwind's `lg` breakpoint: the width where the sidebar shows full labels. */
export const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/** Server renders the grouped layout; the client re-checks right after hydration. */
function getServerSnapshot() {
  return false;
}

/** True only on desktop viewports (1024px and wider), false on phone and tablet. */
export function useIsDesktop() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
