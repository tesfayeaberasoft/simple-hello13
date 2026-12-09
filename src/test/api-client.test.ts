import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_API_BASE_URL, apiRequest, onAuthExpired, resolvedApiBaseUrl, tenantPath } from "@/services/apiClient";
import { useDb } from "@/stores/db";
import { useTenant } from "@/stores/tenant";
import { useAuth } from "@/stores/auth";
import { useSyncQueue } from "@/lib/sync-queue";
import { FORBIDDEN, SESSION_EXPIRED } from "@/types/tenant";
import { t } from "@/i18n";

describe("Sanctum apiClient & sync queue flush", () => {
  beforeEach(() => {
    useAuth.setState({ userId: "u-1", token: "tok-abc", tenantSlug: "bontu" });
    useSyncQueue.getState().reset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("defaults to http://127.0.0.1:8000/api and scopes tenant paths", () => {
    expect(DEFAULT_API_BASE_URL).toBe("http://127.0.0.1:8000/api");
    expect(resolvedApiBaseUrl()).toBe("http://127.0.0.1:8000/api");
    expect(tenantPath("bontu", "/students")).toBe("/tenants/bontu/students");
  });

  it("ignores a previous school's delayed 401 without signing the new session out", async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://127.0.0.1:8000/api');
    let finish: ((response: Response) => void) | undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const expired = vi.fn();
    const off = onAuthExpired(expired);
    const pending = apiRequest('/v1/students');
    useAuth.getState().setSession('u-2', 'new-token', 'woliso');
    if (!finish) throw new Error('Request did not start');
    finish(new Response('{}', { status: 401 }));
    expect(await pending).toMatchObject({ ok: false, status: 403 });
    expect(expired).not.toHaveBeenCalled();
    expect(useAuth.getState().userId).toBe('u-2');
    off();
  });

  it("sends Accept, Bearer token, X-Tenant-Slug and handles 401/403/network errors in Amharic", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8000/api");
    const fetchMock = vi.spyOn(globalThis, "fetch");

    // 401 triggers auth-expired event + Amharic error
    let expired = false;
    const off = onAuthExpired(() => {
      expired = true;
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 401 }));
    const r401 = await apiRequest("/v1/students", { idempotencyKey: "uuid-1" });
    off();
    expect(r401.ok).toBe(false);
    if (!r401.ok) expect(r401.error).toBe(SESSION_EXPIRED);
    expect(expired).toBe(true);
    const call = fetchMock.mock.calls[0];
    if (!call) throw new Error("Missing fetch call");
    const [, init] = call;
    const headers = init?.headers as Record<string, string>;
    expect(headers["Accept"]).toBe("application/json");
    expect(headers["Authorization"]).toBe("Bearer tok-abc");
    expect(headers["X-Tenant-Slug"]).toBe("bontu");
    expect(headers["X-Client-UUID"]).toBe("uuid-1");

    // 403 returns Amharic forbidden message
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 403 }));
    const r403 = await apiRequest("/v1/admin");
    expect(r403.ok).toBe(false);
    if (!r403.ok) expect(r403.error).toBe(FORBIDDEN);

    // Network error returns status 0 + Amharic network error
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const rNet = await apiRequest("/v1/students");
    expect(rNet.ok).toBe(false);
    if (!rNet.ok) {
      expect(rNet.status).toBe(0);
      expect(rNet.error).toBe(t.tenant.networkError);
    }
  });

  it("marks offline finance_payment as pending verification and flushes when online", async () => {
    const school = useTenant.getState().getSchool("bontu");
    if (!school) throw new Error("Missing school");
    useDb.getState().activateTenant(school);
    useDb.setState({ historyMutations: [{ kind: "year", record: { id: "payment-year", tenantId: school.id, schoolSlug: school.slug, isSample: false, kind: "financial", year: 2020, startDate: "2018-01-01", endDate: "2018-12-31" } }] });
    const item = await useSyncQueue
      .getState()
      .enqueue({ kind: "finance_payment", data: { amount: 250, description: "ወርሃዊ መዋጮ", date: "2018-07-01" } }, "መዋጮ");
    expect(item.pending_verification).toBe(true);
    expect(item.sync_status).toBe("pending");
    expect(item.school_slug).toBe("bontu");
    expect(item.user_id).toBe("u-1");

    const res = await useSyncQueue.getState().syncNow();
    expect(res).toEqual({ synced: 1, failed: 0 });
    const updated = useSyncQueue.getState().items.find((i) => i.clientUuid === item.clientUuid);
    if (!updated) throw new Error("Missing queued item");
    expect(updated.sync_status).toBe("synced");
    expect(updated.pending_verification).toBe(false);
  });
});