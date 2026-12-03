import { describe, it, expect } from "vitest";
import { persistBrandingImages } from "@/lib/rules/branding";

describe("new school registration images", () => {
  it("succeeds with no images and never calls storage", async () => {
    let calls = 0;
    const r = await persistBrandingImages({ logo_url: "", login_bg_url: "" }, async () => { calls++; return "x"; });
    expect(calls).toBe(0);
    expect(r.failed).toEqual([]);
    expect(r.saved).toEqual({ logo_url: "", login_bg_url: "" });
  });
  it("stores provided images by reference", async () => {
    const r = await persistBrandingImages({ logo_url: "data:image/webp;a", login_bg_url: "" }, async (k) => `ref-${k}`);
    expect(r.saved.logo_url).toBe("ref-logo_url");
    expect(r.failed).toEqual([]);
  });
  it("drops only the failing image when storage quota is exceeded", async () => {
    const r = await persistBrandingImages({ logo_url: "data:image/webp;a", login_bg_url: "data:image/webp;b" }, async (k) => {
      if (k === "login_bg_url") throw new DOMException("full", "QuotaExceededError");
      return "ref";
    });
    expect(r.saved).toEqual({ logo_url: "ref", login_bg_url: "" });
    expect(r.failed).toEqual(["login_bg_url"]);
  });
});
