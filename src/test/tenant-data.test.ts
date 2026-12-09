import { beforeEach, describe, expect, it } from "vitest";
import { useDb, tenantSeedData } from "@/stores/db";
import { tenantBranding, tenantDbKey } from "@/lib/rules/tenant-data";
import type { School } from "@/types/tenant";

const school = (slug: string, schoolName: string, location: string): School => ({
  id: `school-${slug}`, slug, schoolName, location, phone: "", email: "", status: "active", createdAt: "2026-01-01T00:00:00.000Z",
});
const woliso = school("woliso", "ቅዱስ ሚካኤል ወልዕሶ ሰንበት ትምህርት ቤት", "ወልዕሶ");
const fresh = school("adama", "አዳማ ሰንበት ትምህርት ቤት", "አዳማ");
const manager = { id: "mgr-1", username: "adama", fullName: "አበበ ከበደ", email: "", phone: "", role: "manager" as const, active: true, failedLogins: 0, createdAt: "2026-01-01" };

beforeEach(() => {
  localStorage.clear();
  useDb.getState().activateTenant(null);
});

describe("tenant header branding", () => {
  it("two schools show their own distinct names", () => {
    expect(tenantBranding(woliso, "LEGACY").name).toBe("ቅዱስ ሚካኤል ወልዕሶ ሰንበት ትምህርት ቤት");
    expect(tenantBranding(fresh, "LEGACY").name).toBe("አዳማ ሰንበት ትምህርት ቤት");
    expect(tenantBranding(fresh, "LEGACY").location).toBe("አዳማ");
  });
  it("uses the legacy name only outside a school", () => {
    expect(tenantBranding(undefined, "LEGACY").name).toBe("LEGACY");
  });
});

describe("tenant-scoped records", () => {
  it("a newly registered school starts clean with no default classes and only its manager", () => {
    const d = tenantSeedData(fresh, manager);
    expect(d.classes).toHaveLength(0);
    expect(d.users.map((u) => u.id)).toEqual(["mgr-1"]);
    expect(d.students).toHaveLength(1);
    expect(d.students[0]).toMatchObject({ fullName: manager.fullName, classId: "", tenantId: fresh.id });
    expect(d.transactions).toHaveLength(0);
    expect(d.assets).toHaveLength(0);
    expect(d.events).toHaveLength(0);
    expect(d.settings.schoolName).toBe("አዳማ ሰንበት ትምህርት ቤት");
  });

  it("records added in one school never appear in another", () => {
    const db = () => useDb.getState();
    db().activateTenant(woliso);
    const wolisoStudents = db().students.length;
    db().activateTenant(fresh, manager);
    expect(db().tenantSlug).toBe("adama");
    expect(db().students).toHaveLength(1);
    expect(db().students[0]?.tenantId).toBe(fresh.id);
    db().pushNotification({ title: "ልዩ", body: "", kind: "info" });
    expect(db().notifications).toHaveLength(1);

    db().activateTenant(woliso);
    expect(db().students).toHaveLength(wolisoStudents);
    expect(db().notifications.some((n) => n.title === "ልዩ")).toBe(false);

    db().activateTenant(fresh, manager);
    expect(db().notifications).toHaveLength(1);
    expect(localStorage.getItem(tenantDbKey("adama"))).not.toBeNull();
  });
});
