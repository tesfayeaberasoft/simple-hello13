import type { AcademicYear } from "@/types/models";

/** Seeded sample academic-year ids; only demo schools may keep them. */
export const SEED_ACADEMIC_YEAR_IDS = new Set(["ay-2018", "ay-2019", "ay-2020"]);

/**
 * Drops sample academic years that older versions copied into a non-demo school, keeping any
 * year that the school's own records already reference so no history is lost.
 */
export function stripSeedAcademicYears<T extends { academicYears?: AcademicYear[] }>(data: T): void {
  if (!Array.isArray(data.academicYears)) return;
  const { academicYears, ...rest } = data;
  const body = JSON.stringify(rest);
  data.academicYears = academicYears.filter((y) => !SEED_ACADEMIC_YEAR_IDS.has(y.id) || body.includes(`"${y.id}"`));
}

const overlaps = (a: Pick<AcademicYear, "startDate" | "endDate">, b: Pick<AcademicYear, "startDate" | "endDate">) =>
  a.startDate <= b.endDate && a.endDate >= b.startDate;

/** A year added in Year closing becomes a school academic year; the first one becomes active. */
export function addAcademicPeriod(
  years: AcademicYear[],
  def: { id: string; name: string; startDate: string; endDate: string },
): AcademicYear[] {
  if (years.some((y) => y.id === def.id || overlaps(y, def))) return years;
  const status = years.some((y) => y.status === "active") ? "planned" : "active";
  return [...years, { ...def, status }];
}

/** Closing locks the matching year; reopening makes it usable again (active when no other year is). */
export function applyAcademicPeriodStatus(
  years: AcademicYear[],
  range: { startDate: string; endDate: string },
  status: "closed" | "reopened",
): AcademicYear[] {
  const target = years.find((y) => overlaps(y, range));
  if (!target) return years;
  const otherActive = years.some((y) => y.id !== target.id && y.status === "active");
  const next = status === "closed" ? "closed" : otherActive ? "planned" : "active";
  return years.map((y) => (y.id === target.id ? { ...y, status: next } : y));
}
