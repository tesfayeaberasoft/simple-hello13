import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import * as seed from "@/data/mock";
import { DEFAULT_SCHOOL_NAME, DEFAULT_TENANT_ID, DEFAULT_TENANT_SLUG, isDemoTenant, tenantDbKey } from "@/lib/rules/tenant-data";
import { legacyAuthedRedirectPath, schoolEntryRoute } from "@/lib/rules/tenant-routing";
import { BAJA_SCHOOL, migrateTenantState, useTenant } from "@/stores/tenant";
import { migrateDbData, seedData, tenantSeedData, useDb } from "@/stores/db";
import { useAuth } from "@/stores/auth";
import { usePlatform } from "@/stores/platform";
import { api } from "@/services/api";
import type { School } from "@/types/tenant";

const makeRouter = (path: string) =>
  createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  usePlatform.setState({ adminToken: null, managers: [] });
  useTenant.setState({
    schools: migrateTenantState({}, 0).schools,
    activeSlug: null,
  });
  useDb.getState().activateTenant(null);
});

describe("Baja multi-tenant registration", () => {
  it("includes ባጃ ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት as a default active tenant with slug baja", () => {
    const baja = useTenant.getState().getSchool("baja");
    expect(baja).toBeDefined();
    expect(baja).toMatchObject({
      id: DEFAULT_TENANT_ID,
      schoolName: "ባጃ ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት",
      slug: "baja",
      status: "active",
    });
  });

  it("adds Baja when migrating an older persisted tenant registry without losing existing schools", () => {
    const legacySchools: School[] = [
      { id: "school-woliso", schoolName: "ወልዕሶ", slug: "woliso", location: "ወልዕሶ", phone: "+251900000002", email: "", status: "active", createdAt: "2024-09-01T00:00:00.000Z" },
    ];
    const migrated = migrateTenantState({ schools: legacySchools, activeSlug: null }, 1);
    expect(migrated.schools.map((s) => s.slug)).toEqual(["baja", "woliso"]);
    expect(migrated.schools[0]?.schoolName).toBe(DEFAULT_SCHOOL_NAME);
  });

  it("supports editing, suspending and reactivating Baja like any other school", async () => {
    useTenant.getState().updateSchool(BAJA_SCHOOL.id, { location: "ባጃ ከተማ" });
    expect(useTenant.getState().getSchool("baja")?.location).toBe("ባጃ ከተማ");

    useTenant.getState().setStatus(BAJA_SCHOOL.id, "suspended");
    const blocked = await api.auth.login({ username: "manager", password: seed.DEMO_PASSWORD, schoolSlug: "baja" });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.status).toBe(403);

    useTenant.getState().setStatus(BAJA_SCHOOL.id, "active");
    const allowed = await api.auth.login({ username: "manager", password: seed.DEMO_PASSWORD, schoolSlug: "baja" });
    expect(allowed.ok).toBe(true);
  });
});

describe("Baja sample data & strict tenant isolation", () => {
  it("scopes all existing sample data and sample users to Baja (tenant_id: school-baja, slug: baja)", () => {
    const baja = useTenant.getState().getSchool("baja")!;
    useDb.getState().activateTenant(baja);
    const db = useDb.getState();

    expect(db.tenantSlug).toBe("baja");
    expect(db.tenantId).toBe("school-baja");
    expect(db.settings.schoolName).toBe("ባጃ ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት");
    expect(db.users).toHaveLength(15); // eight retained accounts plus seven registered student heads
    expect(db.users.every((u) => u.tenantId === "school-baja")).toBe(true);
    expect(db.students).toHaveLength(seed.students.length);
    expect(db.classes).toHaveLength(seed.classes.length);
    expect(db.attendanceSessions).toHaveLength(seed.attendanceSessions.length);
    expect(db.transactions).toHaveLength(seed.transactions.length);
    expect(db.assets).toHaveLength(seed.assets.length);
    expect(db.events).toHaveLength(seed.events.length);
    expect(db.tasks).toHaveLength(seed.tasks.length);
    expect(db.announcements).toHaveLength(seed.announcements.length);
    expect(db.notifications).toHaveLength(seed.notifications.length);
    for (const d of seed.departments) expect(db.departments.some(x => x.id === d.id)).toBe(true);
    expect(new Set(db.departments.map(d => d.standardKey).filter(Boolean)).size).toBe(9);
    expect(db.mezmurs).toHaveLength(seed.mezmurs.length);
    expect(localStorage.getItem(tenantDbKey("baja"))).not.toBeNull();
  });

  it("keeps Woliso, Hosanna, Bontu and newly registered schools completely free of Baja sample data and users", async () => {
    expect(isDemoTenant("baja")).toBe(true);
    expect(isDemoTenant("woliso")).toBe(false);
    expect(isDemoTenant("hosanna")).toBe(false);
    expect(isDemoTenant("bontu")).toBe(false);

    for (const slug of ["woliso", "hosanna", "bontu"]) {
      const school = useTenant.getState().getSchool(slug)!;
      const data = tenantSeedData(school);
      expect(data.users).toHaveLength(0);
      expect(data.students).toHaveLength(0);
      expect(data.attendanceSessions).toHaveLength(0);
      expect(data.transactions).toHaveLength(0);
      expect(data.assets).toHaveLength(0);
      expect(data.events).toHaveLength(0);
      expect(data.tasks).toHaveLength(0);
      expect(data.announcements).toHaveLength(0);
      expect(data.notifications).toHaveLength(0);
      expect(data.departments.some(d => seed.departments.some(x => x.id === d.id))).toBe(false);
      expect(data.departments).toHaveLength(9);
      expect(data.mezmurs).toHaveLength(0);
      expect(data.classes).toHaveLength(0);
      expect(data.classes.every((c) => c.teacherIds.length === 0)).toBe(true);

      // Baja's sample user credentials cannot log into another school.
      const res = await api.auth.login({ username: "manager", password: seed.DEMO_PASSWORD, schoolSlug: slug });
      expect(res.ok).toBe(false);
    }
  });

  it("strips leaked v3 Baja seed records from non-Baja schools on v4 migration while keeping custom records", () => {
    const leakedWoliso = seedData();
    leakedWoliso.users.push({
      id: "mgr-custom",
      username: "woliso_mgr",
      fullName: "የወልዕሶ ሰብሳቢ",
      email: "",
      phone: "+251911223344",
      role: "manager",
      active: true,
      failedLogins: 0,
      createdAt: "2026-01-01",
    });
    leakedWoliso.notifications.push({
      id: "notif-custom",
      title: "የወልዕሶ ማሳወቂያ",
      body: "",
      kind: "info",
      createdAt: "2026-01-01T00:00:00",
      read: false,
    });

    const cleaned = migrateDbData(leakedWoliso, 3, "woliso");
    expect(cleaned.users.map((u) => u.id)).toEqual(["mgr-custom"]);
    expect(cleaned.students).toHaveLength(0);
    expect(cleaned.transactions).toHaveLength(0);
    expect(cleaned.notifications.map((n) => n.id)).toEqual(["notif-custom"]);
  });
});

describe("Baja routes & backward compatibility for legacy /login and /dashboard", () => {
  it("resolves /login as a dedicated route (not a school slug) and redirects to /baja/login or /baja/dashboard", async () => {
    const signedOutRouter = makeRouter("/login");
    expect(signedOutRouter.matchRoutes("/login").map((m) => m.routeId as string)).not.toContain("/$schoolSlug");
    await signedOutRouter.load();
    expect(signedOutRouter.state.location.pathname).toBe("/baja/login");

    useAuth.getState().setSession("u-manager", "demo.tok", DEFAULT_TENANT_SLUG);
    const signedInRouter = makeRouter("/login");
    await signedInRouter.load();
    expect(signedInRouter.state.location.pathname).toBe("/baja/dashboard");
  });

  it("resolves /baja entry route to /baja/login when signed out and /baja/dashboard when signed in", async () => {
    expect(schoolEntryRoute("baja", { userId: null, token: null, tenantSlug: null })).toBe("/$schoolSlug/login");
    expect(schoolEntryRoute("baja", { userId: "u-manager", token: "tok", tenantSlug: "baja" })).toBe("/$schoolSlug/dashboard");

    const router = makeRouter("/baja");
    await router.load();
    expect(router.state.location.pathname).toBe("/baja/login");
  });

  it("maps legacy /dashboard safely to /baja/login when signed out and /baja/dashboard when signed in", async () => {
    const hasSchool = (slug: string) => Boolean(useTenant.getState().getSchool(slug));
    expect(legacyAuthedRedirectPath("/dashboard", { userId: null, token: null, tenantSlug: null }, hasSchool)).toEqual({
      path: "/baja/login",
      resolvedSlug: "baja",
      promoteSession: false,
    });
    expect(legacyAuthedRedirectPath("/dashboard", { userId: "u-manager", token: "tok", tenantSlug: null }, hasSchool)).toEqual({
      path: "/baja/dashboard",
      resolvedSlug: "baja",
      promoteSession: true,
    });
    expect(legacyAuthedRedirectPath("/dashboard", { userId: "u-manager", token: "tok", tenantSlug: "baja" }, hasSchool)).toEqual({
      path: "/baja/dashboard",
      resolvedSlug: "baja",
      promoteSession: false,
    });
    // Never double-prefix an already-scoped path
    expect(legacyAuthedRedirectPath("/baja/dashboard", { userId: "u-manager", token: "tok", tenantSlug: "baja" }, hasSchool)).toEqual({
      path: "/baja/dashboard",
      resolvedSlug: "baja",
      promoteSession: false,
    });

    const signedOutDashboard = makeRouter("/dashboard");
    await signedOutDashboard.load();
    expect(signedOutDashboard.state.location.pathname).toBe("/baja/login");

    useAuth.getState().setSession("u-manager", "demo.tok", DEFAULT_TENANT_SLUG);
    const signedInDashboard = makeRouter("/dashboard");
    await signedInDashboard.load();
    expect(signedInDashboard.state.location.pathname).toBe("/baja/dashboard");
  });
});