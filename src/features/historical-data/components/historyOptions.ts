import { t } from "@/i18n";
import type { HistoricalDataset } from "../types/historicalData";

const h = t.history;
const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "am"));

export function historyFilterOptions(data: HistoricalDataset) {
  const enrollments = data.students.flatMap((student) => student.enrollments);
  return {
    department: unique([...data.leadership, ...data.departments].map((row) => row.department)).map((id) => [id, h.department.names[id as keyof typeof h.department.names]] as [string, string]),
    division: unique([...enrollments.map((row) => row.division), ...data.education.map((row) => row.division)]).map((name) => [name, name] as [string, string]),
    level: unique([...enrollments.map((row) => row.level), ...data.education.map((row) => row.level)]).map((name) => [name, name] as [string, string]),
    className: unique([...enrollments.map((row) => row.className), ...data.education.map((row) => row.className)]).map((name) => [name, name] as [string, string]),
  };
}

export function historyStatusOptions(kind: "students" | "leadership" | "departments"): [string, string][] {
  if (kind === "students") return (["active", "inactive", "transferred", "graduated"] as const).map((id) => [id, h.status[id]]);
  if (kind === "leadership") return (["current", "ended"] as const).map((id) => [id, h.status[id]]);
  return Object.entries(h.department.types);
}
