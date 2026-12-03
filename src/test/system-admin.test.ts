import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { usePlatform } from "@/stores/platform";
import { useTenant } from "@/stores/tenant";
import { api } from "@/services/api";
import { checkPlatformCredentials, suggestSlug, validateManager, validatePasswordChange, validateSchool, validateSlug } from "@/lib/rules/schools";

const makeRouter = (path: string) =>
  createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }), context: { queryClient: new QueryClient() } });

describe("/system-admin routes", () => {
  beforeEach(() => usePlatform.setState({ adminToken: null, managers: [] }));

  it.each(["/system-admin/login", "/system-admin/dashboard", "/system-admin/schools"])("%s matches a platform route, not a school slug", (p) => {
    const ids = makeRouter(p).matchRoutes(p).map((m) => m.routeId as string);
    expect(ids.some((id) => id.startsWith("/system-admin"))).toBe(true);
    expect(ids).not.toContain("/$schoolSlug");
  });

  it("sends signed-out visitors from the dashboard to /system-admin/login", async () => {
    const router = makeRouter("/system-admin/dashboard");
    await router.load();
    expect(router.state.location.pathname).toBe("/system-admin/login");
  });

  it("lets a signed-in platform admin open /system-admin/schools", async () => {
    usePlatform.getState().signIn("tok");
    const router = makeRouter("/system-admin/schools");
    await router.load();
    expect(router.state.location.pathname).toBe("/system-admin/schools");
  });

  it("only accepts the platform admin credentials", () => {
    expect(checkPlatformCredentials("sysadmin", "Platform@2026")).toBe(true);
    expect(checkPlatformCredentials("sysadmin", "wrong")).toBe(false);
  });
});

describe("school management rules", () => {
  const schools = useTenant.getState().schools;

  it("rejects taken, reserved and badly formatted slugs", () => {
    expect(validateSlug("bontu", schools)).toBe("taken");
    expect(validateSlug("system-admin", schools)).toBe("reserved");
    expect(validateSlug("Bad Slug", schools)).toBe("format");
    expect(validateSlug("ab", schools)).toBe("length");
    expect(validateSlug("adama", schools)).toBeNull();
  });

  it("allows a school to keep its own slug when edited", () => {
    const bontu = schools.find((x) => x.slug === "bontu")!;
    expect(validateSlug("bontu", schools, bontu.id)).toBeNull();
  });

  it("suggests a unique slug, falling back to email for Amharic names", () => {
    expect(suggestSlug({ schoolName: "ቅዱስ ገብርኤል", email: "adama@ssms.et" }, schools)).toBe("adama");
    expect(suggestSlug({ schoolName: "ቦንቱ", email: "bontu@x.et" }, schools)).toBe("bontu-2");
  });

  it("requires name, location and a valid phone", () => {
    const e = validateSchool({ schoolName: "", slug: "new-school", location: "", phone: "12", email: "bad" }, schools);
    expect(e).toEqual({ schoolName: "required", location: "required", phone: "format", email: "format" });
  });

  it("registers, edits and suspends a school", () => {
    const st = useTenant.getState();
    const created = st.registerSchool({ schoolName: "አዳማ", slug: "adama-test", location: "አዳማ", phone: "+251911000000", email: "", status: "active" });
    useTenant.getState().updateSchool(created.id, { location: "ናዝሬት" });
    useTenant.getState().setStatus(created.id, "suspended");
    const saved = useTenant.getState().schools.find((x) => x.id === created.id)!;
    expect(saved.location).toBe("ናዝሬት");
    expect(saved.status).toBe("suspended");
  });

  it("assigns exactly one School Manager per school and links it on the school", () => {
    const bontu = useTenant.getState().schools.find((x) => x.slug === "bontu")!;
    usePlatform.getState().assignManager(bontu.id, { fullName: "አበበ", username: "abebe", phone: "" });
    const m2 = usePlatform.getState().assignManager(bontu.id, { fullName: "ከበደ", username: "kebede", phone: "" });
    const ms = usePlatform.getState().managers.filter((m) => m.schoolId === bontu.id);
    expect(ms).toHaveLength(1);
    expect(ms[0]?.role).toBe("manager");
    expect(useTenant.getState().schools.find((x) => x.id === bontu.id)?.managerUserId).toBe(m2.id);
    expect(validateManager({ fullName: "x", username: "kebede", phone: "" }, usePlatform.getState().managers).username).toBe("taken");
  });

  it("lets an assigned School Manager log in with temp password and change it", async () => {
    const bontu = useTenant.getState().schools.find((x) => x.slug === "bontu")!;
    const mgr = usePlatform.getState().assignManager(bontu.id, { fullName: "ተስፋዬ", username: "tesfaye", phone: "" });
    expect(mgr.password).toBeTruthy();

    const bad = await api.auth.login({ username: "tesfaye", password: "wrong", schoolSlug: "bontu" });
    expect(bad.ok).toBe(false);

    const first = await api.auth.login({ username: "tesfaye", password: mgr.password!, schoolSlug: "bontu" });
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.data.user.mustChangePassword).toBe(true);

    expect(validatePasswordChange("123", "123")).toBe("length");
    expect(validatePasswordChange("NewPass1", "Other1")).toBe("mismatch");
    expect(validatePasswordChange("NewPass1", "NewPass1")).toBeNull();

    usePlatform.getState().changeManagerPassword(mgr.id, "NewPass1");
    const second = await api.auth.login({ username: "tesfaye", password: "NewPass1", schoolSlug: "bontu" });
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.data.user.mustChangePassword).toBe(false);
  });
});
