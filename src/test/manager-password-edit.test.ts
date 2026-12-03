import { beforeEach, describe, expect, it } from "vitest";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { usePlatform } from "@/stores/platform";
import { migrateTenantState, useTenant } from "@/stores/tenant";
import { DEMO_PASSWORD } from "@/data/mock";

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  usePlatform.setState({ adminToken: null, managers: [] });
  useTenant.setState({ schools: migrateTenantState({}, 0).schools, activeSlug: null });
  useDb.getState().activateTenant(null);
});

const login = (username: string, password: string, schoolSlug: string) => api.auth.login({ username, password, schoolSlug });

describe("editing a pre-existing School Manager's password", () => {
  it("seeded Baja manager: new password signs in on /baja/login, old one is rejected", async () => {
    const baja = useTenant.getState().getSchool("baja")!;
    useDb.getState().activateTenant(baja);
    expect((await login("manager", DEMO_PASSWORD, "baja")).ok).toBe(true);
    useDb.getState().updateUser("u-manager", { password: "  NewPass#1 " });
    const u = useDb.getState().users.find((x) => x.id === "u-manager")!;
    expect(u).toMatchObject({ role: "manager", active: true, password: "NewPass#1" });
    expect((await login("manager", DEMO_PASSWORD, "baja")).ok).toBe(false);
    expect((await login(" Manager ", "NewPass#1", "baja")).ok).toBe(true);
  });

  it("previously assigned manager: editing the school-side account updates the credential login checks", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ደሴ", slug: "dessie-edit", location: "ደሴ", phone: "+251911000009", email: "", status: "active" });
    const mgr = usePlatform.getState().assignManager(school.id, { fullName: "ሰብሳቢ", username: "dessie-mgr", phone: "" });
    const old = mgr.password!;
    useDb.getState().activateTenant(school, { ...(await import("@/lib/rules/schools")).managerToUser(mgr), schoolSlug: school.slug });
    useDb.getState().updateUser(mgr.id, { password: "Fresh-777", mustChangePassword: false });
    const synced = usePlatform.getState().managers.find((m) => m.id === mgr.id)!;
    expect(synced).toMatchObject({ schoolId: school.id, role: "manager", password: "Fresh-777" });
    expect((await login("dessie-mgr", old, school.slug)).ok).toBe(false);
    const res = await login("dessie-mgr", "Fresh-777", school.slug);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.user).toMatchObject({ role: "manager", tenantId: school.id, schoolSlug: school.slug, active: true });
  });

  it("reset password on a manager mirrors the temp password to the platform account", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ባሕር ዳር", slug: "bahirdar-edit", location: "ባሕር ዳር", phone: "+251911000010", email: "", status: "active" });
    const mgr = usePlatform.getState().assignManager(school.id, { fullName: "ሰብሳቢ", username: "bd-mgr", phone: "" });
    useDb.getState().activateTenant(school, (await import("@/lib/rules/schools")).managerToUser(mgr));
    const temp = useDb.getState().resetPassword(mgr.id);
    expect((await login("bd-mgr", mgr.password!, school.slug)).ok).toBe(false);
    expect((await login("bd-mgr", temp, school.slug)).ok).toBe(true);
  });
});

describe("re-assigning a manager from the platform console", () => {
  it("old username/password stop working once the manager is edited", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ጅማ", slug: "jimma-edit", location: "ጅማ", phone: "+251911000011", email: "", status: "active" });
    const first = usePlatform.getState().assignManager(school.id, { fullName: "ሰብሳቢ", username: "jimma-old", phone: "" });
    expect((await login("jimma-old", first.password!, school.slug)).ok).toBe(true);
    const next = usePlatform.getState().assignManager(school.id, { fullName: "ሰብሳቢ", username: "jimma-new", phone: "" });
    expect((await login("jimma-old", first.password!, school.slug)).ok).toBe(false);
    expect((await login("jimma-new", next.password!, school.slug)).ok).toBe(true);
  });
});
