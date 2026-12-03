import { describe, expect, it } from "vitest";
import { baseStudentUsername, isValidUsername, studentUsername, takenUsernames, uniqueUsername } from "@/lib/rules/student-username";

describe("student usernames", () => {
  it("defaults from the student code", () => expect(baseStudentUsername("ቅሚ-007")).toBe("stu007"));
  it("adds a suffix when taken", () => expect(uniqueUsername("stu007", ["STU007", "stu007-2"])).toBe("stu007-3"));
  it("prefers saved, then account, then code", () => {
    expect(studentUsername({ id: "a", code: "ቅሚ-1", username: "abebe" }, [])).toBe("abebe");
    expect(studentUsername({ id: "a", code: "ቅሚ-1" }, [{ studentId: "a", username: "acc" }])).toBe("acc");
    expect(studentUsername({ id: "a", code: "ቅሚ-1" }, [])).toBe("stu1");
  });
  it("rejects invalid usernames", () => {
    expect(isValidUsername("ab")).toBe(false);
    expect(isValidUsername("አበበ")).toBe(false);
    expect(isValidUsername("abebe.k")).toBe(true);
  });
  it("editing a student ignores their own username", () => {
    const st = [{ id: "a", code: "ቅሚ-1", username: "x1" }, { id: "b", code: "ቅሚ-2", username: "x2" }];
    expect(takenUsernames(st, [], "a")).toEqual(["x2"]);
  });
});
