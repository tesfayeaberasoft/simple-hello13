import { describe, expect, it } from "vitest";
import { rootRedirectTarget } from "@/lib/rules/tenant-routing";

const has = (s: string) => ["baja", "woliso"].includes(s);
const out = { userId: null, token: null, tenantSlug: null };

describe("rootRedirectTarget", () => {
  it("signed-in school session goes to its dashboard", () => {
    expect(rootRedirectTarget({ userId: "u", token: "t", tenantSlug: "woliso" }, "baja", has))
      .toEqual({ to: "/$schoolSlug/dashboard", params: { schoolSlug: "woliso" } });
  });
  it("signed-out goes to last visited school login", () => {
    expect(rootRedirectTarget(out, "woliso", has)).toEqual({ to: "/$schoolSlug/login", params: { schoolSlug: "woliso" } });
  });
  it("defaults to baja login with no or unknown last school", () => {
    expect(rootRedirectTarget(out, null, has).params.schoolSlug).toBe("baja");
    expect(rootRedirectTarget(out, "ghost", has).params.schoolSlug).toBe("baja");
  });
  it("session for unknown school is not trusted", () => {
    expect(rootRedirectTarget({ userId: "u", token: "t", tenantSlug: "ghost" }, null, has).to).toBe("/$schoolSlug/login");
  });
});
