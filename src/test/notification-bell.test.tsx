import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SidebarLinks } from "@/components/layout/AppShell";
import { navFor } from "@/components/layout/nav-config";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { t } from "@/i18n";
import type { Announcement, AppNotification, User } from "@/types/models";

const user: User = {
  id: "finance-user",
  username: "finance-user",
  fullName: "የፋይናንስ ኃላፊ",
  email: "",
  phone: "",
  role: "finance",
  active: true,
  tenantId: "tenant-baja",
  schoolSlug: "baja",
  failedLogins: 0,
  createdAt: "2026-01-01",
};

const notification = (id: string, title: string, createdAt: string): AppNotification => ({
  id,
  role: "finance",
  title,
  body: `${title} ዝርዝር`,
  kind: "info",
  createdAt,
  read: false,
});

const initialNotifications = [
  notification("oldest", "የቆየ ማስታወቂያ", "2026-12-01T08:00:00.000Z"),
  notification("third", "ሦስተኛ ማስታወቂያ", "2026-12-03T08:00:00.000Z"),
  notification("newest", "አዲስ ማስታወቂያ", "2026-12-04T08:00:00.000Z"),
  notification("second", "ሁለተኛ ማስታወቂያ", "2026-12-02T08:00:00.000Z"),
];

async function renderShell(path = "/baja/finance") {
  const root = createRootRoute({
    component: () => (
      <>
        <NotificationBell />
        <SidebarLinks items={navFor("finance")} collapsed={false} />
        <Outlet />
      </>
    ),
  });
  const finance = createRoute({
    getParentRoute: () => root,
    path: "/$schoolSlug/finance",
    component: () => <h1>{t.nav.finance}</h1>,
  });
  const announcements = createRoute({
    getParentRoute: () => root,
    path: "/$schoolSlug/announcements",
    component: () => <h1>{t.workspace.announcements}</h1>,
  });
  const router = createRouter({
    routeTree: root.addChildren([finance, announcements]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  useDb.setState({
    tenantId: user.tenantId ?? null,
    tenantSlug: "baja",
    users: [user],
    notifications: initialNotifications,
    announcements: [],
    students: [],
    classes: [],
    departments: [],
    roleHolders: [],
    leadershipAssignments: [],
    leadershipPositions: [],
    leadershipPolicies: [],
  });
  useAuth.getState().setSession(user.id, "notification-test", "baja");
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("notification bell announcement preview", () => {
  it("keeps only the three newest items and evicts the oldest visible item when a fourth arrives", async () => {
    await renderShell();
    fireEvent.click(screen.getByRole("button", { name: t.nav.notifications }));

    const preview = () => within(screen.getByTestId("notification-preview-list"));
    expect(preview().getAllByRole("listitem")).toHaveLength(3);
    expect(preview().getByText("አዲስ ማስታወቂያ")).toBeInTheDocument();
    expect(preview().getByText("ሦስተኛ ማስታወቂያ")).toBeInTheDocument();
    expect(preview().getByText("ሁለተኛ ማስታወቂያ")).toBeInTheDocument();
    expect(preview().queryByText("የቆየ ማስታወቂያ")).not.toBeInTheDocument();

    act(() => {
      useDb.setState({
        notifications: [
          notification("fourth", "አራተኛው አዲስ ማስታወቂያ", "2026-12-05T08:00:00.000Z"),
          ...useDb.getState().notifications,
        ],
      });
    });

    expect(preview().getAllByRole("listitem")).toHaveLength(3);
    expect(preview().getByText("አራተኛው አዲስ ማስታወቂያ")).toBeInTheDocument();
    expect(preview().queryByText("ሁለተኛ ማስታወቂያ")).not.toBeInTheDocument();
  });

  it("previews real school-scoped announcement records and excludes another school", async () => {
    const announcement = (id: string, title: string, createdAt: string, tenantId = "tenant-baja"): Announcement => ({
      id,
      tenant_id: tenantId,
      schoolSlug: tenantId === "tenant-baja" ? "baja" : "other",
      title,
      body: `${title} ዝርዝር`,
      priority: "normal",
      targetType: "role",
      targetIds: ["finance"],
      authorId: "chairperson",
      authorName: "ሰብሳቢ",
      createdAt,
      readBy: [],
    });
    useDb.setState({
      notifications: [],
      announcements: [
        announcement("a-old", "የቆየ ትክክለኛ ማስታወቂያ", "2026-12-01T08:00:00.000Z"),
        announcement("a-second", "ሁለተኛ ትክክለኛ ማስታወቂያ", "2026-12-02T08:00:00.000Z"),
        announcement("a-third", "ሦስተኛ ትክክለኛ ማስታወቂያ", "2026-12-03T08:00:00.000Z"),
        announcement("a-new", "አዲስ ትክክለኛ ማስታወቂያ", "2026-12-04T08:00:00.000Z"),
        announcement("a-foreign", "የሌላ ትምህርት ቤት ማስታወቂያ", "2026-12-05T08:00:00.000Z", "other-tenant"),
      ],
    });
    await renderShell();
    fireEvent.click(screen.getByRole("button", { name: t.nav.notifications }));

    const preview = within(screen.getByTestId("notification-preview-list"));
    expect(preview.getAllByRole("listitem")).toHaveLength(3);
    expect(preview.getByText("አዲስ ትክክለኛ ማስታወቂያ")).toBeInTheDocument();
    expect(preview.getByText("ሦስተኛ ትክክለኛ ማስታወቂያ")).toBeInTheDocument();
    expect(preview.getByText("ሁለተኛ ትክክለኛ ማስታወቂያ")).toBeInTheDocument();
    expect(preview.queryByText("የቆየ ትክክለኛ ማስታወቂያ")).not.toBeInTheDocument();
    expect(preview.queryByText("የሌላ ትምህርት ቤት ማስታወቂያ")).not.toBeInTheDocument();
  });

  it("opens the canonical school announcements page from Finance and selects its menu item", async () => {
    const router = await renderShell("/baja/finance");
    fireEvent.click(screen.getByRole("button", { name: t.nav.notifications }));
    fireEvent.click(screen.getByRole("link", { name: t.actions.seeAll }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/baja/announcements"));
    expect(screen.getByRole("heading", { name: t.workspace.announcements })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t.nav.announcements })).toHaveAttribute("aria-current", "page");
  });
});
