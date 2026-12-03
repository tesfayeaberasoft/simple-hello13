import { useParams } from "@tanstack/react-router";
import { scopePath } from "@/lib/scoped-path";

/** Returns a function mapping root paths to `/:schoolSlug/...` when a school is in the URL. */
export function useScopedPath() {
  const params = useParams({ strict: false }) as { schoolSlug?: string };
  return (to: string) => scopePath(params.schoolSlug, to);
}
