/** Desktop modal width tiers, chosen from what the dialog actually contains. */
export type DialogSizing = "auto" | "form" | "detail" | "compact" | "medium" | "wide";
export type DialogTier = "detail" | "detail-rich" | "compact" | "medium" | "wide";

export type DialogContentProfile = {
  /** Editable text inputs, selects, comboboxes and textareas. */
  fields: number;
  /** Checkboxes, switches and radio groups (roster rows mark attendance with these). */
  toggles: number;
  /** Tables or table-like row lists. */
  tables: number;
  /** A multi-column form/detail grid is present. */
  multiColumn: boolean;
  /** Visible text length, for read-only content. */
  textLength: number;
  hasForm: boolean;
};

export const DIALOG_TIER_WIDTH: Record<DialogTier, string> = {
  detail: "36rem", // max-w-xl
  "detail-rich": "48rem", // max-w-3xl
  compact: "42rem", // max-w-2xl
  medium: "48rem", // max-w-3xl
  wide: "56rem", // max-w-4xl
};

export function dialogTier(sizing: DialogSizing, p: DialogContentProfile): DialogTier {
  if (sizing === "compact" || sizing === "medium" || sizing === "wide") return sizing;
  const editable = p.fields + p.toggles > 0 || p.hasForm;
  const asForm = sizing === "form" || (sizing === "auto" && editable);
  if (asForm) {
    if (p.toggles >= 6 || (p.tables > 0 && p.fields + p.toggles > 0)) return "wide";
    if (p.multiColumn || p.fields >= 5) return "medium";
    return "compact";
  }
  return p.tables > 0 || p.multiColumn || p.textLength > 420 ? "detail-rich" : "detail";
}

export function profileDialog(el: HTMLElement): DialogContentProfile {
  const enabled = ":not([disabled]):not([aria-disabled='true'])";
  const fields = el.querySelectorAll(
    `input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not([readonly])${enabled}, textarea:not([readonly])${enabled}, select${enabled}, [role='combobox']${enabled}`,
  ).length;
  const toggles = el.querySelectorAll(
    `input[type='checkbox']${enabled}, input[type='radio']${enabled}, [role='checkbox']${enabled}, [role='switch']${enabled}, [role='radio']${enabled}`,
  ).length;
  const tables = el.querySelectorAll("table, [role='table'], [role='grid']").length;
  const multiColumn = !!el.querySelector("[class*='grid-cols-2'], [class*='grid-cols-3'], [class*='grid-cols-4']");
  return { fields, toggles, tables, multiColumn, textLength: (el.textContent ?? "").trim().length, hasForm: !!el.querySelector("form") };
}
