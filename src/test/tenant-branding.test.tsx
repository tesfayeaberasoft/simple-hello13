import "fake-indexeddb/auto";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveBrandingImage, resolveBrandingImage, removeBrandingImage } from "@/lib/branding-images";
import { IMAGE_LIMITS, imageDimensions } from "@/lib/rules/branding";
import { useTenant } from "@/stores/tenant";
import { TenantProvider } from "@/context/tenant";
import { Route, TenantLoginPage } from "@/routes/$schoolSlug/login";
import { useBrandingImage } from "@/hooks/use-branding-image";
import type { School } from "@/types/tenant";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return { ...actual, useNavigate: () => vi.fn() };
});

const logo = "data:image/webp;base64,bG9nbw==";
const photo = "data:image/jpeg;base64,cGhvdG8=";
const school: School = { id: "branding-a", schoolName: "ትምህርት ቤት ሀ", slug: "branding-a", location: "አዲስ አበባ", phone: "0912345678", email: "", status: "active", createdAt: "2026-11-26" };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
/** Empties memory only, then reloads from storage (setState alone would also overwrite storage). */
async function reload() {
  const raw = localStorage.getItem("ssms-tenants");
  useTenant.setState({ schools: [] });
  if (raw) localStorage.setItem("ssms-tenants", raw);
  await useTenant.persist.rehydrate();
}
function ensureSchool() { if (!useTenant.getState().schools.some((s) => s.id === school.id)) useTenant.getState().registerSchool(school); }
function expectSplitLayout(container: HTMLElement) {
  const layout = container.querySelector(".login-page");
  expect(layout).toHaveClass("flex-col", "sm:grid", "sm:grid-cols-[45fr_55fr]");
  expect(layout).not.toHaveClass("login-custom");
  expect(container.querySelector('[data-testid="login-brand-panel"]')).not.toBeNull();
  expect(container.querySelector('[data-testid="login-form-panel"]')).not.toBeNull();
}

describe("school branding persistence and isolation", () => {
  it("persists a compressed logo in IndexedDB and a small reference in the tenant registry across rehydration", async () => {
    const reference = await saveBrandingImage(school.id, "logo_url", logo);
    useTenant.getState().registerSchool({ ...school, logo_url: reference });
    await reload();
    expect(useTenant.getState().getSchool(school.slug)?.logo_url).toBe(reference);
    expect(reference).not.toContain("base64");
    expect(await resolveBrandingImage(school.id, "logo_url", reference)).toBe(logo);
  });

  it("persists the login background independently of the logo", async () => {
    const reference = await saveBrandingImage(school.id, "login_bg_url", photo);
    ensureSchool();
    useTenant.getState().updateSchool(school.id, { login_bg_url: reference });
    await reload();
    expect(useTenant.getState().getSchool(school.slug)?.login_bg_url).toBe(reference);
    expect(await resolveBrandingImage(school.id, "login_bg_url", reference)).toBe(photo);
  });

  it("rejects another school's references and the wrong image kind", async () => {
    const reference = await saveBrandingImage(school.id, "logo_url", logo);
    expect(await resolveBrandingImage("branding-b", "logo_url", reference)).toBe("");
    expect(await resolveBrandingImage(school.id, "login_bg_url", reference)).toBe("");
    await removeBrandingImage("branding-b", "logo_url", reference);
    expect(await resolveBrandingImage(school.id, "logo_url", reference)).toBe(logo);
  });

  it("clears persisted branding and deletes only the owned image", async () => {
    const reference = await saveBrandingImage(school.id, "logo_url", logo);
    ensureSchool();
    useTenant.getState().updateSchool(school.id, { logo_url: "" });
    await removeBrandingImage(school.id, "logo_url", reference);
    await reload();
    expect(useTenant.getState().getSchool(school.slug)?.logo_url).toBe("");
    expect(await resolveBrandingImage(school.id, "logo_url", reference)).toBe("");
  });

  it("accepts future HTTPS storage URLs without rewriting them", async () => {
    const url = "https://storage.example.org/schools/a/logo.webp";
    expect(await saveBrandingImage(school.id, "logo_url", url)).toBe(url);
    expect(await resolveBrandingImage(school.id, "logo_url", url)).toBe(url);
  });

  it("uses the same two-column login and renders only the current school's branding", async () => {
    const a = { ...school, logo_url: await saveBrandingImage(school.id, "logo_url", logo), login_bg_url: await saveBrandingImage(school.id, "login_bg_url", photo) };
    vi.spyOn(Route, "useParams").mockReturnValue({ schoolSlug: a.slug });
    const { rerender, container } = render(<TenantProvider slug={a.slug} school={a}><TenantLoginPage /></TenantProvider>);
    await waitFor(() => expect(container.querySelector(`img[src="${logo}"]`)).not.toBeNull());
    await waitFor(() => expect(container.querySelector(`img[src="${photo}"]`)).not.toBeNull());
    expectSplitLayout(container);
    const brandPanel = container.querySelector('[data-testid="login-brand-panel"]');
    expect(brandPanel?.querySelector(`img[src="${logo}"]`)).not.toBeNull();
    expect(brandPanel?.querySelector(`img[src="${photo}"]`)).not.toBeNull();
    expect(container.querySelector('[data-testid="login-form-panel"]')?.querySelector(`img[src="${photo}"]`)).toBeNull();

    const b = { ...school, id: "branding-b", slug: "branding-b", schoolName: "ትምህርት ቤት ለ" };
    vi.spyOn(Route, "useParams").mockReturnValue({ schoolSlug: b.slug });
    rerender(<TenantProvider slug={b.slug} school={b}><TenantLoginPage /></TenantProvider>);
    expectSplitLayout(container);
    expect(container.querySelector(`img[src="${logo}"]`)).toBeNull();
    expect(container.querySelector(`img[src="${photo}"]`)).toBeNull();
    expect(container.querySelector('img[src="/church-fallback.jpg"]')).not.toBeNull();
  });

  it("drops a previous school's resolved result immediately during an in-place switch", async () => {
    const reference = await saveBrandingImage(school.id, "logo_url", logo);
    function Probe({ id }: { id: string }) { return <output data-testid="image">{useBrandingImage(id, "logo_url", reference)}</output>; }
    const { rerender } = render(<Probe id={school.id} />);
    await waitFor(() => expect(screen.getByTestId("image").textContent).toBe(logo));
    act(() => rerender(<Probe id="branding-b" />));
    expect(screen.getByTestId("image").textContent).toBe("");
  });

  it("resizes uploads within their bounds without enlarging small images", () => {
    expect(imageDimensions(4000, 2000, IMAGE_LIMITS.login_bg_url)).toEqual({ width: 1920, height: 960 });
    expect(imageDimensions(1000, 2000, IMAGE_LIMITS.logo_url)).toEqual({ width: 192, height: 384 });
    expect(imageDimensions(100, 80, IMAGE_LIMITS.logo_url)).toEqual({ width: 100, height: 80 });
  });
});