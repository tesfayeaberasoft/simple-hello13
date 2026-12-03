import { beforeEach, describe, expect, it } from "vitest";
import { canManageClasses, cleanLevel, inLevel, levelsOf, teacherCovers } from "@/lib/rules/classes";
import { rankClass } from "@/lib/rules/education";
import { useSyncQueue } from "@/lib/sync-queue";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import type { Assessment, Role, SchoolClass } from "@/types/models";

const kids: SchoolClass = { id: "c1", name: "ሕፃናት", level: "", academicYearId: "y1", teacherIds: [], room: "", schedule: "", color: "brand", sublevels: [{ id: "a", name: "ሕፃናት ሀ" }, { id: "b", name: "ሕፃናት ለ" }] };
const plain: SchoolClass = { ...kids, id: "c2", name: "ወጣቶች", sublevels: [] };
const classes = [kids, plain];

describe("class permissions", () => {
  it("only the chairperson can create or edit classes and levels", () => {
    expect(canManageClasses("school_manager")).toBe(true);
    expect(canManageClasses("education_head")).toBe(false);
  });
});

describe("optional levels inside a class", () => {
  it("offers levels only for classes that have them", () => {
    expect(levelsOf(classes, "c1").map((l) => l.name)).toEqual(["ሕፃናት ሀ", "ሕፃናት ለ"]);
    expect(levelsOf(classes, "c2")).toEqual([]);
  });
  it("registration and timetable keep a level only when it belongs to the class", () => {
    expect(cleanLevel(classes, "c1", "a")).toBe("a");
    expect(cleanLevel(classes, "c2", "a")).toBeUndefined();
    expect(cleanLevel(classes, "c1", undefined)).toBeUndefined();
  });
  it("no level filter means all levels of the class", () => {
    expect(inLevel("a", undefined)).toBe(true);
    expect(inLevel(undefined, undefined)).toBe(true);
    expect(inLevel("b", "a")).toBe(false);
  });
  it("teacher assignment covers all levels unless specific ones are picked", () => {
    expect(teacherCovers(["c1"], [], "c1", "b")).toBe(true);
    expect(teacherCovers(["c1"], ["c1:a"], "c1", "a")).toBe(true);
    expect(teacherCovers(["c1"], ["c1:a"], "c1", "b")).toBe(false);
    expect(teacherCovers([], [], "c1")).toBe(false);
  });
  it("scores can be ranked for one level or the whole class", () => {
    const row = (studentId: string, level_id: string, coursework: number): Assessment => ({ id: studentId, tenant_id: "t", academicYearId: "y1", classId: "c1", studentId, level_id, subject: "ግዕዝ", coursework, exam: 50 });
    const list = [row("s1", "a", 30), row("s2", "b", 40)];
    expect(rankClass(list, "c1", "y1").map((r) => r.studentId)).toEqual(["s2", "s1"]);
    expect(rankClass(list, "c1", "y1", "a").map((r) => r.studentId)).toEqual(["s1"]);
  });
});

describe("offline class creation", () => {
  const signIn = (role: Role) => {
    const db = useDb.getState();
    const base = db.users[0]!;
    const user = db.users.find((u) => u.role === role) ?? { ...base, id: `test-${role}`, username: `test-${role}`, role };
    if (!db.users.some((u) => u.id === user.id)) useDb.setState({ users: [...db.users, user] });
    useAuth.setState({ userId: user.id, token: "tok", tenantSlug: db.tenantSlug });
  };
  beforeEach(() => { useSyncQueue.getState().reset(); });
  it("queues a class with levels and syncs it", async () => {
    signIn("school_manager");
    const year = useDb.getState().academicYears[0]!.id;
    const record: SchoolClass = { ...kids, id: "offline-class", name: "አዲስ ሕፃናት", academicYearId: year };
    const item = await useSyncQueue.getState().enqueue({ kind: "class_save", data: record }, record.name);
    expect(item.sync_status).toBe("pending");
    const res = await useSyncQueue.getState().syncNow();
    expect(res.failed).toBe(0);
    expect(useSyncQueue.getState().items.find((i) => i.clientUuid === item.clientUuid)?.sync_status).toBe("synced");
  });
  it("refuses a class saved by the education head", () => {
    signIn("education_head");
    const year = useDb.getState().academicYears[0]!.id;
    expect(useDb.getState().saveClass({ ...kids, id: "eh-class", name: "የተከለከለ", academicYearId: year }).ok).toBe(false);
  });
  it("syncs the queued class into the class list with its levels", () => {
    expect(useDb.getState().classes.find((c) => c.id === "offline-class")?.sublevels?.map((l) => l.name)).toEqual(["ሕፃናት ሀ", "ሕፃናት ለ"]);
  });
});
