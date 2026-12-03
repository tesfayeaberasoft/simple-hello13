import { can } from "@/lib/permissions";
import type { ClassLevel, Role, SchoolClass } from "@/types/models";

/** Only the chairperson (and the legacy manager alias) may create or edit classes and their optional levels. */
export function canManageClasses(role: Role | undefined): boolean {
  return can(role, "classes.manage");
}

/** A class needs a name unique within its academic year; optional levels need unique, non-empty names. */
export function validateClassDraft(classes: SchoolClass[], draft: SchoolClass): boolean {
  const name = draft.name.trim();
  if (!name || !draft.academicYearId) return false;
  if (classes.some(c => c.id !== draft.id && c.academicYearId === draft.academicYearId && c.name.trim() === name)) return false;
  const levels = (draft.sublevels ?? []).map(l => l.name.trim());
  return levels.every(Boolean) && new Set(levels).size === levels.length;
}

export interface ClassChoice { value: string; classId: string; levelId?: string; label: string; }

/** Selector options built from the classes a school created: one per class, plus one per optional level. */
export function classChoices(classes: SchoolClass[], academicYearId?: string): ClassChoice[] {
  return classes.filter(c => !academicYearId || c.academicYearId === academicYearId).flatMap(c => [
    { value: c.id, classId: c.id, label: c.name },
    ...(c.sublevels ?? []).map((l: ClassLevel) => ({ value: `${c.id}:${l.id}`, classId: c.id, levelId: l.id, label: `${c.name} — ${l.name}` })),
  ]);
}

/** The optional levels configured inside one class (empty when the class has none). */
export function levelsOf(classes: readonly SchoolClass[], classId: string): ClassLevel[] {
  return classes.find(c => c.id === classId)?.sublevels ?? [];
}

/** Keeps a level only when it belongs to the chosen class; otherwise the record applies to the whole class. */
export function cleanLevel(classes: readonly SchoolClass[], classId: string, levelId?: string): string | undefined {
  return levelId && levelsOf(classes, classId).some(l => l.id === levelId) ? levelId : undefined;
}

/** A filter without a level matches everything; a specific level matches only records in that level. */
export function inLevel(recordLevel: string | undefined, filterLevel: string | undefined): boolean {
  return !filterLevel || recordLevel === filterLevel;
}

/** Teacher assignment: `levelKeys` holds "classId:levelId"; a class with no picked level means all its levels. */
export function teacherCovers(classIds: readonly string[], levelKeys: readonly string[] | undefined, classId: string, levelId?: string): boolean {
  if (!classIds.includes(classId)) return false;
  const picked = (levelKeys ?? []).filter(k => k.startsWith(`${classId}:`));
  return !picked.length || !levelId || picked.includes(`${classId}:${levelId}`);
}
