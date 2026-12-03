import { useId } from "react";
import { Field } from "@/components/common/Field";
import { selectClass } from "@/components/finance/ModuleUi";
import { levelsOf } from "@/lib/rules/classes";
import type { SchoolClass } from "@/types/models";
import { t } from "@/i18n";

/** Optional level selector shown only when the chosen class has levels; empty value = all levels. */
export function LevelPick({ classes, classId, value, onChange, label = t.students.classLevel }: { classes: readonly SchoolClass[]; classId: string; value: string | undefined; onChange: (v: string | undefined) => void; label?: string }) {
  const id = useId();
  const levels = levelsOf(classes, classId);
  if (!levels.length) return null;
  return (
    <Field label={label} htmlFor={id}>
      <select id={id} className={selectClass} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{t.students.allLevels}</option>
        {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </Field>
  );
}
