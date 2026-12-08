import { describe, expect, it } from "vitest";
import { dialogTier, DIALOG_TIER_WIDTH, type DialogContentProfile } from "@/lib/ui/dialog-sizing";

const base: DialogContentProfile = { fields: 0, toggles: 0, tables: 0, multiColumn: false, textLength: 100, hasForm: false };

describe("desktop dialog sizing tiers", () => {
  it("keeps compact single-column forms like income/expense comfortably on desktop", () => {
    expect(dialogTier("form", { ...base, fields: 4, hasForm: true })).toBe("compact");
    expect(DIALOG_TIER_WIDTH.compact).toBe("42rem");
  });
  it("gives multi-field or two-column forms a mid-wide layout", () => {
    expect(dialogTier("auto", { ...base, fields: 6, hasForm: true })).toBe("medium");
    expect(dialogTier("form", { ...base, fields: 3, multiColumn: true, hasForm: true })).toBe("medium");
    expect(DIALOG_TIER_WIDTH.medium).toBe("48rem");
    expect(DIALOG_TIER_WIDTH.detail).toBe("36rem");
  });
  it("keeps roster forms such as attendance wide", () => {
    expect(dialogTier("auto", { ...base, toggles: 20, hasForm: true })).toBe("wide");
    expect(dialogTier("wide", base)).toBe("wide");
    expect(DIALOG_TIER_WIDTH.wide).toBe("56rem");
  });
  it("never cramps read-only details and widens rich ones", () => {
    expect(dialogTier("detail", base)).toBe("detail");
    expect(dialogTier("auto", { ...base, textLength: 900 })).toBe("detail-rich");
    expect(dialogTier("detail", { ...base, multiColumn: true })).toBe("detail-rich");
  });
});
