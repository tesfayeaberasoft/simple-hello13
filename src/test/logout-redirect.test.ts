import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { logoutRedirectPath, logoutRedirectTarget, schoolSlugFromPathname } from "@/lib/rules/tenant-routing";
import { resetTenantSession } from "@/lib/session-isolation";
import { apiRequest, onAuthExpired } from "@/services/apiClient";
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";
import { useSyncQueue } from "@/lib/sync-queue";

describe("multi-tenant logout redirect rules", () => {
  beforeEach(() => {
    useAuth.getState().clear();
    useTenant.getState().clearActive();
    useSyncQueue.getState().reset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("redirects logging out from /woliso/dashboard to /woliso/login", () => {
    expect(logoutRedirectPath({ pathname: "/woliso/dashboard", routeSlug: "woliso" })).toBe("/woliso/login");
    expect(logoutRedirectTarget({ pathname: "/woliso/dashboard", routeSlug: "woliso" })).toEqual({
      to: "/$schoolSlug/login",
      params: { schoolSlug: "woliso" },
    });
  });

  it("redirects from any school-scoped route or active schoolSlug to /:schoolSlug/login", () => {
    expect(logoutRedirectPath({ pathname: "/woliso/profile" })).toBe("/woliso/login");
    expect(logoutRedirectPath({ pathname: "/bontu/students/s1" })).toBe("/bontu/login");
    expect(logoutRedirectPath({ pathname: "/dashboard", tenantSlug: "woliso" })).toBe("/woliso/login");
    expect(logoutRedirectPath({ pathname: "/dashboard", activeSlug: "hosanna" })).toBe("/hosanna/login");
  });

  it("keeps /system-admin/... logout redirecting to /system-admin/login", () => {
    expect(logoutRedirectPath({ pathname: "/system-admin/dashboard" })).toBe("/system-admin/login");
    expect(logoutRedirectPath({ pathname: "/system-admin/schools", tenantSlug: "woliso" })).toBe("/system-admin/login");
    expect(logoutRedirectTarget({ pathname: "/system-admin/dashboard" })).toEqual({ to: "/system-admin/login" });
  });

  it("redirects legacy non-slugged routes without schoolSlug to /", () => {
    expect(schoolSlugFromPathname("/dashboard")).toBeNull();
    expect(schoolSlugFromPathname("/profile")).toBeNull();
    expect(schoolSlugFromPathname("/announcements")).toBeNull();
    expect(logoutRedirectPath({ pathname: "/dashboard" })).toBe("/");
    expect(logoutRedirectTarget({ pathname: "/profile" })).toEqual({ to: "/" });
  });

  it("clears active session & cached data on logout from /woliso/dashboard and resolves /woliso/login route", async () => {
    useAuth.getState().setSession("u-1", "tok-woliso", "woliso");
    useTenant.getState().setActiveSlug("woliso");
    const queryClient = new QueryClient();
    queryClient.setQueryData(["students", "woliso"], [{ id: "s1" }]);

    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/woliso/dashboard"] }),
      context: { queryClient },
    });
    await router.load();

    const target = logoutRedirectTarget({
      pathname: router.state.location.pathname,
      tenantSlug: useAuth.getState().tenantSlug,
      activeSlug: useTenant.getState().activeSlug,
    });
    resetTenantSession();
    queryClient.clear();
    await router.navigate({ ...target, replace: true });

    expect(router.state.location.pathname).toBe("/woliso/login");
    expect(useAuth.getState()).toMatchObject({ userId: null, token: null, tenantSlug: null });
    expect(useTenant.getState().activeSlug).toBeNull();
    expect(queryClient.getQueryData(["students", "woliso"])).toBeUndefined();
    // School registry remains intact so /woliso/login can render Woliso's name and location.
    const woliso = useTenant.getState().getSchool("woliso");
    expect(woliso?.schoolName).toBe("ቅዱስ ሚካኤል ወልዕሶ ሰንበት ትምህርት ቤት");
    expect(woliso?.location).toBe("ወልዕሶ");
  });

  it("401 session expiration while in /woliso/dashboard resolves /woliso/login and clears session", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8000/api");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 401 }));
    useAuth.getState().setSession("u-1", "tok-woliso", "woliso");
    useTenant.getState().setActiveSlug("woliso");

    let redirectTo: string | null = null;
    const off = onAuthExpired(() => {
      redirectTo = logoutRedirectPath({
        pathname: "/woliso/dashboard",
        tenantSlug: useAuth.getState().tenantSlug,
        activeSlug: useTenant.getState().activeSlug,
      });
      resetTenantSession();
    });

    const res = await apiRequest("/v1/students");
    off();

    expect(res.ok).toBe(false);
    expect(redirectTo).toBe("/woliso/login");
    expect(useAuth.getState()).toMatchObject({ userId: null, token: null, tenantSlug: null });
  });
});