import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useDb } from "@/stores/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common/Field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/common/AdaptiveDialog";
import { DEFAULT_TENANT_ID } from "@/lib/rules/tenant-data";
import { t } from "@/i18n";
import type { Department } from "@/types/models";

const o = t.organization;

/** Create or edit a department: name, head and active state go through the tenant-checked store rule. */
export function DepartmentEditor({ department, onClose }: { department?: Department; onClose: () => void }) {
  const db = useDb();
  const tenantId = db.tenantId ?? DEFAULT_TENANT_ID;
  const [name, setName] = useState(department?.name ?? "");
  const [description, setDescription] = useState(department?.description ?? "");
  const [head, setHead] = useState(department?.headUserId ?? "");
  const [active, setActive] = useState(department?.active ?? true);
  const heads = db.users.filter(u => u.active && u.role !== "student" && u.role !== "system_admin" && (!u.tenantId || u.tenantId === tenantId));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const base: Department = department ?? { id: crypto.randomUUID(), name: "", description: "", leaderName: "", color: "brand", icon: "Users" };
    const { headUserId: _old, ...rest } = base;
    const record: Department = { ...rest, tenant_id: tenantId, name, description, active, ...(head ? { headUserId: head } : {}), leaderName: head ? base.leaderName : "" };
    const r = db.applyOrganizationChange({ entity: "department", record });
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(t.toast.saved);
    onClose();
  };
  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden">
        <DialogHeader><DialogTitle>{department ? department.name : o.addDepartment}</DialogTitle><DialogDescription>{o.departmentsHint}</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-1">
          <Field label={o.department} htmlFor="dep-name"><Input id="dep-name" className="tap" required value={name} onChange={e => setName(e.target.value)} /></Field>
          <Field label={t.labels.description} htmlFor="dep-desc" optional><Input id="dep-desc" className="tap" value={description} onChange={e => setDescription(e.target.value)} /></Field>
          <Field label={o.head} htmlFor="dep-head" optional>
            <select id="dep-head" className="tap w-full min-w-0 rounded-xl border bg-background px-3" value={head} onChange={e => setHead(e.target.value)}>
              <option value="">{o.unassigned}</option>
              {heads.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}
            </select>
          </Field>
          <label className="tap flex items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={active} onChange={e => setActive(e.target.checked)} />{o.activate}</label>
          <div className="flex flex-wrap gap-2"><Button type="submit" className="tap">{t.actions.save}</Button><Button type="button" variant="outline" className="tap" onClick={onClose}>{t.actions.cancel}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
