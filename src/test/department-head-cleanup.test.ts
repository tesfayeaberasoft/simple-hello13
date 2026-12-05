import { describe, expect, it } from "vitest";
import { cleanOrphanDepartmentHeads } from "@/lib/rules/department-head-cleanup";
import { eligibleDepartmentHeads, organizationError } from "@/lib/rules/organization";
import { migrateDbData, seedData } from "@/stores/db";
import * as seed from "@/data/mock";
import type { Department, Student, User } from "@/types/models";

const T = "t1";
describe("seed department head cleanup", () => {
  it("seed has no unlinked non-student heads and reassigns their work to the chairperson", () => {
    const data = seedData();
    expect(data.users.some(u => u.id === "u-dev" || u.id === "u-mezmur")).toBe(false);
    expect(data.tasks.find(x => x.id === "tk-4")?.assigneeUserId).toBe("u-manager");
    expect(data.tasks.find(x => x.id === "tk-5")?.assigneeUserId).toBe("u-manager");
    expect(data.announcements.find(a => a.id === "an-5")?.authorId).toBe("u-manager");
    expect(data.tasks).toHaveLength(seed.tasks.length);
    expect(data.auditLogs.some(l => l.userId === "u-dev" || l.userId === "u-mezmur")).toBe(false);
    const names = new Set(data.students.map(s => s.fullName));
    expect(data.departments.every(d => !d.leaderName || names.has(d.leaderName))).toBe(true);
    expect(data.departmentMembers.every(m => names.has(m.name))).toBe(true);
  });

  it("migrates stored state idempotently and preserves scores, finance, assets and teachers", () => {
    const stored = JSON.parse(JSON.stringify({ ...seedData(), users: seed.users, tasks: seed.tasks, auditLogs: seed.auditLogs, departmentMembers: seed.departmentMembers, departments: seed.departments }));
    const keep = JSON.stringify([stored.assessments, stored.transactions, stored.assets, stored.teachers]);
    const once = migrateDbData(stored, 14, null);
    expect(once.users.some(u => u.id === "u-dev")).toBe(false);
    expect(once.tasks.find(x => x.id === "tk-5")?.assigneeName).toBe("ሔለን ገብረ ሥላሴ");
    expect(JSON.stringify([once.assessments, once.transactions, once.assets, once.teachers])).toBe(keep);
    const twice = cleanOrphanDepartmentHeads(JSON.parse(JSON.stringify(once)), "baja");
    expect(twice.tasks).toEqual(once.tasks);
    expect(twice.users).toEqual(once.users);
  });
});

describe("department edit head rule", () => {
  const student: Student = { id: "s1", tenantId: T, fullName: "ተማሪ", status: "active" } as Student;
  const users = [
    { id: "su", role: "student", studentId: "s1", active: true, tenantId: T },
    { id: "tu", role: "teacher", active: true, tenantId: T },
    { id: "other", role: "student", studentId: "s2", active: true, tenantId: T },
  ] as User[];
  const dep = (headUserId: string): Department => ({ id: "d", tenant_id: T, name: "ልማት", description: "", leaderName: "", color: "", icon: "", headUserId });
  it("offers only active registered students of the same school", () => {
    expect(eligibleDepartmentHeads(users, [student], T).map(u => u.id)).toEqual(["su"]);
  });
  it("rejects a non-student head and accepts a registered student", () => {
    const base = { departments: [], divisions: [], levels: [], users, students: [student] };
    expect(organizationError(base, { entity: "department", record: dep("tu") }, T)).not.toBeNull();
    expect(organizationError(base, { entity: "department", record: dep("su") }, T)).toBeNull();
  });
});
