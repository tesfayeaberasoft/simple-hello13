import { FilterX } from "lucide-react";
import { t } from "@/i18n";
import { FilterBar } from "@/components/common/FilterBar";
import { ReadableSelect } from "@/components/common/ReadableSelect";
import { Field } from "@/components/common/Field";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/common/DateField";
import { Button } from "@/components/ui/button";
import type { CalendarType, HistoricalFilterState } from "../types/historicalData";
import { yearLabel } from "../rules/historicalRules";

const h = t.history;
export type FilterField = "financialYear" | "personType" | "category" | "documentType" | "academicYear" | "department" | "division" | "level" | "className" | "status" | "personType" | "category" | "documentType" | "dates";
type Opt = [string, string];

export function HistoricalFilters({ value, onChange, calendar, years, fields, options = {} }: {
  value: HistoricalFilterState; onChange: (f: HistoricalFilterState) => void; calendar: CalendarType; years: number[];
  fields: FilterField[]; options?: Partial<Record<"department" | "division" | "level" | "className" | "status" | "personType" | "category" | "documentType", Opt[]>>;
}) {
  const set = (patch: Record<string, unknown>) => {
    const next = { ...value, ...patch } as Record<string, unknown>;
    for (const k of Object.keys(next)) if (next[k] === "" || next[k] === undefined) delete next[k];
    onChange(next as unknown as HistoricalFilterState);
  };
  const sel = (key: "department" | "division" | "level" | "className" | "status" | "personType" | "category" | "documentType") => fields.includes(key) &&
    <ReadableSelect key={key} label={h.filters[key]} value={String(value[key] ?? "")} options={[{ id: "", name: h.filters.all }, ...(options[key] ?? []).map(([id, name]) => ({ id, name }))]} onChange={(v) => set({ [key]: v || undefined })} />;
  return <FilterBar><div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
    <Field label={h.filters.member}><Input aria-label={h.filters.member} className="tap" value={value.query ?? ""} placeholder={h.filters.search} onChange={(e) => set({ query: e.target.value || undefined })} /></Field>
    {fields.includes("academicYear") && <ReadableSelect label={h.filters.academicYear} value={value.academicYear ? String(value.academicYear) : ""} options={[{ id: "", name: h.filters.all }, ...years.map((y) => ({ id: String(y), name: yearLabel(y, calendar) }))]} onChange={(v) => set({ academicYear: v ? Number(v) : undefined })} />}
    {fields.includes("financialYear") && <ReadableSelect label={h.filters.financialYear} value={String(value.financialYear ?? "")} options={[{ id: "", name: h.filters.all }, ...years.map(y => ({ id: String(y), name: yearLabel(y, calendar) }))]} onChange={v => set({ financialYear: v ? Number(v) : undefined })} />}
    {sel("personType")}{sel("category")}{sel("documentType")}
    {sel("department")}{sel("division")}{sel("level")}{sel("className")}{sel("status")}
    {fields.includes("dates") && <>
      <Field label={h.filters.from}>{calendar === "ethiopian" ? <DateField optional value={value.from ?? ""} onChange={(from) => set({ from: from || undefined })} /> : <Input aria-label={h.filters.from} className="tap" type="date" value={value.from ?? ""} onChange={(e) => set({ from: e.target.value || undefined })} />}</Field>
      <Field label={h.filters.to}>{calendar === "ethiopian" ? <DateField optional value={value.to ?? ""} onChange={(to) => set({ to: to || undefined })} /> : <Input aria-label={h.filters.to} className="tap" type="date" value={value.to ?? ""} onChange={(e) => set({ to: e.target.value || undefined })} />}</Field>
    </>}
    <div className="flex items-end"><Button type="button" variant="outline" className="tap h-auto min-h-11 w-full whitespace-normal" onClick={() => onChange({ calendar })}><FilterX className="h-4 w-4 shrink-0" />{h.filters.clear}</Button></div>
  </div></FilterBar>;
}
