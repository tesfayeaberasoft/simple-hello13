import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { MoreSheet, SidebarLinks } from "@/components/layout/AppShell";
import { navFor, type NavItem } from "@/components/layout/nav-config";
import { t } from "@/i18n";

// The sidebar resolves school-scoped hrefs itself; the grouping rules do not depend on them.
vi.mock("@/hooks/use-scoped-path", () => ({ useScopedPath: () => (path: string) => path }));

const GROUPS = Object.keys(t.nav.groups) as Array<keyof typeof t.nav.groups>;
const GROUP_LABELS = GROUPS.map((g) => t.nav.groups[g]);

/** jsdom has no layout, so the media query the sidebar listens to is driven by width directly. */
function setViewport(width: number) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => {
      const min = /\(min-width:\s*(\d+)px\)/.exec(query);
      const max = /\(max-width:\s*(\d+)px\)/.exec(query);
      const matches = min ? width >= Number(min[1]) : max ? width <= Number(max[1]) : false;
      return {
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => {},
      };
    },
  });
}

/** The links need a router for their active state, so every probe renders inside one. */
async function renderWith(node: ReactNode) {
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => node,
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return render(<RouterProvider router={router} />);
}

const menu = navFor("school_manager");
const flatOrder = GROUPS.flatMap((g) => menu.filter((i) => i.group === g).map((i) => i.label));

describe("sidebar category groupings", () => {
  afterEach(() => cleanup());

  it("drops category headers and divisions on the 1440px desktop sidebar", async () => {
    setViewport(1440);
    const { container } = await renderWith(<SidebarLinks items={menu} collapsed={false} />);

    expect(container.querySelectorAll("nav ul li a").length).toBeGreaterThan(1);
    for (const label of GROUP_LABELS) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(container.querySelectorAll("nav > ul")).toHaveLength(1);
    expect(container.querySelectorAll("nav > div")).toHaveLength(0);
  });

  it("keeps every desktop menu item in its existing order", async () => {
    setViewport(1440);
    const { container } = await renderWith(<SidebarLinks items={menu} collapsed={false} />);

    const shown = Array.from(container.querySelectorAll("nav ul li a")).map((a) => a.textContent);
    expect(shown).toEqual(flatOrder);
  });

  it("keeps category groupings on the 768px tablet sidebar", async () => {
    setViewport(768);
    const { container } = await renderWith(<SidebarLinks items={menu} collapsed={false} />);

    expect(screen.getByText(t.nav.groups.academic)).toBeInTheDocument();
    expect(screen.getByText(t.nav.groups.operations)).toBeInTheDocument();
    expect(container.querySelectorAll("nav > div").length).toBeGreaterThan(1);
  });

  it("keeps category groupings on the 390px phone sidebar", async () => {
    setViewport(390);
    const { container } = await renderWith(<SidebarLinks items={menu} collapsed={false} />);

    expect(screen.getByText(t.nav.groups.academic)).toBeInTheDocument();
    expect(screen.getByText(t.nav.groups.community)).toBeInTheDocument();
    expect(container.querySelectorAll("nav > div").length).toBeGreaterThan(1);
  });

  it("keeps the categorized ሁሉም አገልግሎች sheet on phones", async () => {
    setViewport(390);
    await renderWith(<MoreSheet open onOpenChange={() => {}} items={menu} />);

    expect(screen.getByText(t.nav.moreTitle)).toBeInTheDocument();
    expect(screen.getByText(t.nav.groups.academic)).toBeInTheDocument();
    expect(screen.getByText(t.nav.groups.operations)).toBeInTheDocument();
  });
});
