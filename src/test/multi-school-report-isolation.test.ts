import { describe, expect, it } from "vitest";
import { tenantSeedData, stripGenericPhase3Samples } from "@/stores/db";
import { buildReport, REPORT_KINDS, type ReportData, type ReportDepartment } from "@/lib/rules/reports";
import { checkTenantLogin } from "@/lib/rules/login";
import { emptyRecord } from "@/lib/rules/phase3";
import type { User } from "@/types/models";

const chair = (id: string, tenantId: string, slug: string) =>
  ({ id, username: `${slug}-chair`, fullName: `ሰብሳቢ ${slug}`, role: "school_manager", active: true, tenantId, schoolSlug: slug, password: "pass1234", failedLogins: 0 }) as unknown as User;
const DEPTS: ReportDepartment[] = ["communication", "arts", "mezmur", "secretary"];

function school(id: string, slug: string) {
  const manager = chair(`${slug}-u`, id, slug);
  const data = tenantSeedData({ id, slug, schoolName: `${slug} ሰ/ት/ቤት` }, manager);
  return { scope: { tenantId: id, slug }, manager, db: { ...data, tenantId: id, tenantSlug: slug } as ReportData };
}
const rowsFor = (s: ReturnType<typeof school>, dept: ReportDepartment) =>
  REPORT_KINDS[dept].flatMap((kind) => buildReport(s.db, s.manager, s.scope, { department: dept, kind, period: "annual", year: 2026, segment: 1, classId: "", levelId: "", status: "" }, "2026-11-29")!.rows);

describe("two newly registered schools", () => {
  const a = school("school-alpha", "alpha");
  const b = school("school-beta", "beta");

  it("each Chairperson signs in only to their own school", () => {
    const base = { users: [...a.db.users, ...b.db.users], students: [], password: "pass1234", fallbackPassword: "x", maxFailed: 5, newId: () => "id", today: "2026-11-29" };
    expect(checkTenantLogin({ ...base, username: "alpha-chair", tenant: { id: a.scope.tenantId, slug: "alpha" } }).ok).toBe(true);
    expect(checkTenantLogin({ ...base, username: "alpha-chair", tenant: { id: b.scope.tenantId, slug: "beta" } }).ok).toBe(false);
  });

  it("start with empty communication, arts, mezmur and secretary reports", () => {
    expect(a.db.phase3Records).toEqual([]);
    for (const d of DEPTS) expect(rowsFor(a, d)).toEqual([]);
  });

  it("show only own-school, own-department records with no leakage", () => {
    const add = (s: ReturnType<typeof school>, kind: "message" | "program" | "song" | "meeting") =>
      s.db.phase3Records.push({ ...emptyRecord(kind, s.scope.tenantId, `${s.scope.slug}-${kind}`), title: `${s.scope.slug}:${kind}`, date: "2026-06-01" });
    for (const s of [a, b]) for (const k of ["message", "program", "song", "meeting"] as const) add(s, k);
    const expected: Record<string, string> = { communication: "message", arts: "program", mezmur: "song", secretary: "meeting" };
    for (const d of DEPTS) {
      expect(rowsFor(a, d).map((r) => r[0])).toEqual([`alpha:${expected[d]}`]);
      expect(rowsFor(b, d).map((r) => r[0])).toEqual([`beta:${expected[d]}`]);
    }
    // A mixed dataset still never returns the other school's rows.
    const mixed = { ...a, db: { ...a.db, phase3Records: [...a.db.phase3Records, ...b.db.phase3Records] } };
    for (const d of DEPTS) expect(rowsFor(mixed, d).every((r) => String(r[0]).startsWith("alpha:"))).toBe(true);
    // Another school's Chairperson is refused outright.
    expect(buildReport(a.db, b.manager, a.scope, { department: "arts", kind: "program", period: "annual", year: 2026, segment: 1, classId: "", levelId: "", status: "" }, "x")).toBeNull();
  });

  it("upgrade removes untouched generic samples but keeps edited records", () => {
    const seeded = { ...emptyRecord("message", "school-alpha", "school-alpha-p3-message"), updatedAt: "t", createdAt: "t" };
    const edited = { ...seeded, id: "school-alpha-p3-document", updatedAt: "t2" };
    const data = { phase3Records: [seeded, edited] };
    stripGenericPhase3Samples(data, "school-alpha");
    expect(data.phase3Records.map((r) => r.id)).toEqual(["school-alpha-p3-document"]);
  });
});
