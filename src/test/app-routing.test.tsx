import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("keeps the shared Mezmur library and department management on different routes", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const library = router.matchRoutes("/baja/mezmur-library").at(-1)?.routeId;
    const management = router.matchRoutes("/baja/mezmur").at(-1)?.routeId;

    expect(library).toBe("/$schoolSlug/_authed/mezmur-library");
    expect(management).toBe("/$schoolSlug/_authed/mezmur");
    expect(library).not.toBe(management);
  });

  it("registers the Chairperson-only leadership workspace as a separate route", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/baja/leadership").at(-1)?.routeId).toBe("/$schoolSlug/_authed/leadership");
  });

  it.each(["students", "education", "leadership", "departments"])("matches the %s historical category on tenant and legacy URLs", (category) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes(`/baja/history/${category}`).at(-1)?.routeId).toBe(`/$schoolSlug/_authed/history/${category}`);
    expect(router.matchRoutes(`/history/${category}`).at(-1)?.routeId).toBe(`/_authenticated/history/${category}`);
  });

  it("matches dashboard index routes separately from their history layouts", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/baja/history").at(-1)?.routeId).toBe("/$schoolSlug/_authed/history/");
    expect(router.matchRoutes("/history").at(-1)?.routeId).toBe("/_authenticated/history/");
  });
});
