import { useState } from "react";
import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { Input } from "@/components/ui/input";
import { Records, Pick } from "@/components/finance/ModuleUi";
import { Field } from "@/components/common/Field";
import { DateField } from "@/components/common/DateField";
import { HistoricalWorkspace } from "./HistoricalWorkspace";
import { HistoryDetail, Facts } from "./HistoryDetail";
import { HistoryStats } from "./HistoryStats";
import { buildAuditLog, filterAudit, storeAuditEntries } from "../rules/part3Rules";
import { formatHistoryDate } from "../rules/historicalRules";
import type { HistoricalFilterState } from "../types/historicalData";

const h = t.history, a = h.audit;

/** Filterable, read-only audit trail of the active school only. */
export function AuditLogPage() {
  const [filters, setFilters] = useState<HistoricalFilterState>({ calendar: "ethiopian" });
  const [f, setF] = useState({ entity: "", actor: "", from: "", to: "", query: "" });
  const [openId, setOpenId] = useState<string | null>(null);
  const logs = useDb(s => s.auditLogs), users = useDb(s => s.users), storeTenant = useDb(s => s.tenantId);
  return <HistoricalWorkspace active="audit" filters={filters} setFilters={setFilters}>{({ data, calendar, context }) => {
    const all = [...buildAuditLog(data, context), ...(storeTenant === context.tenantId ? storeAuditEntries(logs, context) : [])].sort((x, y) => y.at.localeCompare(x.at));
    const rows = filterAudit(all, f);
    const name = (id: string) => users.find(u => u.id === id)?.fullName ?? a.unknownActor;
    const actors = [...new Set(all.map(r => r.actorId))].filter(Boolean).map(id => ({ id, name: name(id) }));
    const open = rows.find(r => r.id === openId);
    const label = (e: string) => a.entities[e as keyof typeof a.entities] ?? e;
    const actionLabel = (action: string) => a.actions[action as keyof typeof a.actions] ?? action;
    return <>
      <p className="text-sm leading-relaxed text-muted-foreground">{a.intro}</p>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5 [&>*]:min-w-0">
        <Input aria-label={a.search} placeholder={a.search} className="tap min-h-11 sm:col-span-2 xl:col-span-1 self-end" value={f.query} onChange={e => setF({ ...f, query: e.target.value })} />
        <Pick optional label={a.entity} value={f.entity} onChange={v => setF({ ...f, entity: v })} options={Object.entries(a.entities).map(([id, n]) => ({ id, name: n }))} />
        <Pick optional label={a.actor} value={f.actor} onChange={v => setF({ ...f, actor: v })} options={actors} />
        <Field label={h.filters.from}>{calendar === "ethiopian" ? <DateField optional value={f.from} onChange={from => setF({ ...f, from })} /> : <Input type="date" aria-label={h.filters.from} value={f.from} onChange={e => setF({ ...f, from: e.target.value })} />}</Field>
        <Field label={h.filters.to}>{calendar === "ethiopian" ? <DateField optional value={f.to} onChange={to => setF({ ...f, to })} /> : <Input type="date" aria-label={h.filters.to} value={f.to} onChange={e => setF({ ...f, to: e.target.value })} />}</Field>
      </div>
      <HistoryStats items={[[a.total, rows.length]]} />
      <Records headers={[a.at, a.actor, a.entity, a.action]} emptyTitle={h.noMatch} rows={rows.map(r => ({ id: r.id, onOpen: () => setOpenId(r.id), cells: [formatHistoryDate(r.at, calendar), name(r.actorId), label(r.entity), actionLabel(r.action)] }))} />
      {open && <HistoryDetail open title={a.detail} onClose={() => setOpenId(null)}><Facts items={[[a.actor, name(open.actorId)], [a.action, actionLabel(open.action)], [a.entity, label(open.entity)], [a.record, open.recordId], [a.at, `${formatHistoryDate(open.at, calendar)}${open.at.length > 10 ? ` · ${open.at.slice(11, 16)}` : ""}`], [a.details, open.details || "—"]]} /></HistoryDetail>}
    </>;
  }}</HistoricalWorkspace>;
}
