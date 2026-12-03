import { describe, expect, it } from "vitest";
import { scopePath } from "@/lib/scoped-path";

describe("scopePath", () => {
  it("prefixes nav paths with the school slug", () => {
    expect(scopePath("st-michael", "/dashboard")).toBe("/st-michael/dashboard");
  });
  it("keeps legacy root paths when no school is active", () => {
    expect(scopePath(undefined, "/dashboard")).toBe("/dashboard");
  });
  it("does not double-prefix", () => {
    expect(scopePath("st-michael", "/st-michael/students")).toBe("/st-michael/students");
  });
});
