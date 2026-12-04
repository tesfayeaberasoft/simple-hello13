import { describe, expect, it } from "vitest";
import { emptyRecord, moduleForKind, moduleKinds, workspaceAllows, messagePublished, audienceIncludes, phase3Error, nextDocumentVersion, memberCardIdentity, pendingMeetingActions } from "@/lib/rules/phase3";
import { navFor } from "@/components/layout/nav-config";
import type { RoleHolder, Student, User } from "@/types/models";

const T = "tenant-a";
const u = (role: User["role"], extra: Partial<User> = {}) => ({ id: `u-${role}`, fullName: role, role, ...extra }) as User;
const student = { id: "s1", code: "STU-001", classId: "c1", division_id: "d1" } as unknown as Student;
const rec = (kind: Parameters<typeof emptyRecord>[0], patch: Record<string, unknown> = {}) => ({ ...emptyRecord(kind, T, `id-${kind}-abcdefgh`), title: "ርዕስ", ...patch });

describe("Mezmur vs Arts separation", () => {
  it("kinds belong to exactly one module", () => {
    expect(moduleKinds.mezmur).toEqual(["song", "practice", "media"]);
    expect(moduleKinds.arts).toEqual(["program", "rehearsal"]);
    for (const k of moduleKinds.mezmur) expect(moduleForKind(k)).toBe("mezmur");
    for (const k of moduleKinds.arts) expect(moduleForKind(k)).toBe("arts");
  });
  it("arts head cannot save mezmur records and vice versa", () => {
    const song = rec("song", { body: "ግጥም" });
    const program = rec("program", { date: "2026-12-01", location: "አዳራሽ" });
    expect(phase3Error(song, [], T, u("arts_head"), [], [])).not.toBeNull();
    expect(phase3Error(program, [], T, u("mezmur_head"), [], [])).not.toBeNull();
    expect(phase3Error(song, [], T, u("mezmur_head"), [], [])).toBeNull();
    expect(phase3Error(program, [], T, u("arts_head"), [], [])).toBeNull();
  });
  it("rehearsal must link an arts program, not a mezmur song", () => {
    const song = rec("song", { id: "song1", body: "x" });
    const r = rec("rehearsal", { date: "2026-12-01", location: "አዳራሽ", linkedId: "song1" });
    expect(phase3Error(r, [song], T, u("arts_head"), [], [])).not.toBeNull();
  });
  it("rejects another tenant's record", () => {
    expect(phase3Error(rec("song", { body: "x", tenant_id: "tenant-b" }), [], T, u("mezmur_head"), [], [])).not.toBeNull();
  });
});

describe("Communication", () => {
  const now = "2026-11-28T12:00:00Z";
  it("scheduled vs published", () => {
    expect(messagePublished(rec("message", { status: "published" }), now)).toBe(true);
    expect(messagePublished(rec("message", { status: "scheduled", date: "2099-01-01", startTime: "09:00" }), now)).toBe(false);
    expect(messagePublished(rec("message", { status: "scheduled", date: "2020-01-01", startTime: "09:00" }), now)).toBe(true);
    expect(messagePublished(rec("message", { status: "draft" }), now)).toBe(false);
  });
  it("scheduling in the past is rejected, future accepted", () => {
    const base = { body: "መልዕክት", status: "scheduled", startTime: "09:00" };
    expect(phase3Error(rec("message", { ...base, date: "2020-01-01" }), [], T, u("communication_head"), [], [])).not.toBeNull();
    expect(phase3Error(rec("message", { ...base, date: "2099-01-01" }), [], T, u("communication_head"), [], [])).toBeNull();
  });
  it("targeted audiences need targets", () => {
    for (const targetType of ["class", "division", "department"])
      expect(phase3Error(rec("message", { body: "x", status: "published", targetType }), [], T, u("communication_head"), [], [])).not.toBeNull();
  });
  it("audience filtering", () => {
    const stu = u("student", { studentId: "s1" });
    const tea = u("teacher", { classIds: ["c9"] });
    const dep = u("teacher", { departmentId: "dep1" });
    expect(audienceIncludes(rec("message", { targetType: "all" }), tea, [], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "students" }), stu, [student], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "students" }), tea, [student], [])).toBe(false);
    expect(audienceIncludes(rec("message", { targetType: "teachers" }), tea, [], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "class", targetIds: ["c1"] }), stu, [student], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "class", targetIds: ["c9"] }), tea, [], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "division", targetIds: ["d1"] }), stu, [student], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "division", targetIds: ["d2"] }), stu, [student], [])).toBe(false);
    expect(audienceIncludes(rec("message", { targetType: "department", targetIds: ["dep1"] }), dep, [], [])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "department", targetIds: ["dep1"] }), tea, [], [])).toBe(false);
    const activeHolder: RoleHolder = { id: "holder-1", studentId: "s1", tenant_id: T, departmentId: "dep1", roleTitle: "ኃላፊ", meetingsHeld: 0, meetingsAttended: 0, status: "active", since: "2026-01-01" };
    expect(audienceIncludes(rec("message", { targetType: "responsibility" }), stu, [student], [activeHolder])).toBe(true);
    expect(audienceIncludes(rec("message", { targetType: "responsibility" }), stu, [student], [{ ...activeHolder, status: "completed" }])).toBe(false);
    expect(audienceIncludes(rec("message", { targetType: "responsibility" }), stu, [student], [])).toBe(false);
  });
});

describe("Secretary", () => {
  const sec = u("secretary");
  it("minutes require a linked meeting", () => {
    expect(phase3Error(rec("minutes", { body: "ቃለ ጉባኤ" }), [], T, sec, [], [sec])).not.toBeNull();
    const meeting = rec("meeting", { id: "m1", date: "2026-12-01", location: "ቢሮ" });
    expect(phase3Error(rec("minutes", { body: "ቃለ ጉባኤ", linkedId: "m1" }), [meeting], T, sec, [], [sec])).toBeNull();
  });
  it("action items need owner and deadline; pending count tracks status", () => {
    const bad = rec("meeting", { date: "2026-12-01", location: "ቢሮ", actions: [{ id: "a", title: "x", ownerId: sec.id, deadline: "", resolution: "", status: "planned" }] });
    expect(phase3Error(bad, [], T, sec, [], [sec])).not.toBeNull();
    const m = rec("meeting", { actions: [
      { id: "a", title: "x", ownerId: sec.id, deadline: "2026-12-05", resolution: "", status: "planned" },
      { id: "b", title: "y", ownerId: sec.id, deadline: "2026-12-05", resolution: "", status: "completed" },
    ] });
    expect(pendingMeetingActions([m, rec("document")])).toBe(1);
  });
  it("document archive is versioned and is a secretary (not finance) record", () => {
    expect(moduleForKind("document")).toBe("secretary");
    const v1 = rec("document", { body: "v1", version: 1 });
    const v2 = nextDocumentVersion(v1, { ...v1, body: "v2" });
    expect(v2.version).toBe(2);
    expect(v2.versions[0]).toMatchObject({ version: 1, body: "v1" });
    expect(phase3Error(v1, [], T, u("finance"), [], [])).not.toBeNull();
  });
  it("member ID card identity carries school, member, card and number", () => {
    const card = rec("card", { memberId: "s1", issueDate: "2026-11-28" });
    expect(phase3Error(card, [], T, sec, [student], [sec])).toBeNull();
    expect(phase3Error({ ...card, issueDate: "" }, [], T, sec, [student], [sec])).not.toBeNull();
    const id = memberCardIdentity(card, student);
    expect(id.number).toBe("STU-001-ABCDEFGH");
    expect(JSON.parse(id.qr)).toEqual({ school: T, member: "s1", card: card.id, number: id.number });
  });
});

describe("Role navigation isolation", () => {
  const heads = { mezmur_head: "/mezmur", arts_head: "/arts", communication_head: "/communication", secretary: "/secretary" } as const;
  it.each(Object.entries(heads))("%s keeps its own workspace before the shared pages", (role, path) => {
    const items = navFor(role as User["role"]);
    const ownItems = items.filter((item) => item.key.startsWith(role));
    expect(ownItems.length).toBeGreaterThan(0);
    expect(ownItems.every((n) => n.to === path)).toBe(true);
  });
  it.each(Object.entries(heads))("%s cannot open other workspaces", (role, path) => {
    const r = role as User["role"];
    expect(workspaceAllows(r, `/s${path}`)).toBe(true);
    expect(workspaceAllows(r, "/s/profile")).toBe(true);
    for (const other of [...Object.values(heads), "/finance", "/dashboard", "/students"].filter((p) => p !== path))
      expect(workspaceAllows(r, `/s${other}`)).toBe(false);
  });
  it("other roles are not restricted by workspace guard", () => {
    expect(workspaceAllows("school_manager", "/s/finance")).toBe(true);
  });
});
