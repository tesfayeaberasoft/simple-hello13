import { useQuickDone, type Quick } from "@/components/quick/quick";
import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { useCurrentUser, useCan } from "@/hooks/use-session";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Fab } from "@/components/common/Fab";
import { RequirePerm } from "@/components/common/RequirePerm";
import { EmptyState } from "@/components/common/EmptyState";
import { Field } from "@/components/common/Field";
import { DateText } from "@/components/common/DateText";
import { DateField } from "@/components/common/DateField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, SafeDialogContent, DialogBody, DialogFooter, safeDialog, DialogHeader, DialogTitle, DialogDescription } from "@/components/common/AdaptiveDialog";
import type { Task, TaskStatus } from "@/types/models";
import { todayIso } from "@/lib/ethiopian-calendar";
import { leadershipScopeFor, workspaceAssignments } from "@/lib/rules/department-workspace";
import { taskVisibleToUser, taskRecipients, taskManageAllowed } from "@/lib/rules/tasks";
import { DEFAULT_TENANT_ID, DEFAULT_TENANT_SLUG } from "@/lib/rules/tenant-data";
import { uuid } from "@/lib/format";
import { submitOrQueue } from "@/lib/sync-queue";
import { rowOpen } from "@/components/common/clickable";
import { DetailGrid } from "@/components/common/DetailGrid";
import { StatusBadge } from "@/components/common/StatusBadge";


const statuses:TaskStatus[]=['Pending','InProgress','Completed'];
export function TasksPage({quick}:{quick?:Quick}={}){
 const db=useDb(),user=useCurrentUser(),manage=useCan('tasks.manage'); const w=t.workspace;
 const [detailId,setDetailId]=useState<string|null>(null);const [open,setOpen]=useState(quick?.action==='task'),[busy,setBusy]=useState<string>(),[assignment,setAssignment]=useState('user');
 const blank=():Omit<Task,'id'|'createdAt'>=>({title:'',description:'',assigneeName:'',dueDate:todayIso(),status:'Pending',priority:'normal'});
 const [saving,setSaving]=useState(false);
 const [selectedRecipients,setSelectedRecipients]=useState<string[]>([]);
 const [form,setForm]=useState(blank); const patch=(v:Partial<typeof form>)=>setForm(f=>({...f,...v}));
 useQuickDone(quick,open);
 if(!user)return null;
 const leadership=leadershipScopeFor(user,workspaceAssignments(db.leadershipAssignments,db.leadershipPositions,db.roleHolders),db.departments,db.tenantId??'school-baja',todayIso(),db.leadershipPolicies);
 const tenant={id:db.tenantId??DEFAULT_TENANT_ID,slug:db.tenantSlug??DEFAULT_TENANT_SLUG};
 const recipients=taskRecipients(user,db.users,db.teachers,db.students,tenant);
 const departments=db.departments.filter(d=>d.tenant_id===tenant.id&&d.active!==false&&(user.role!=='education_head'||d.id===user.departmentId));
 const mine=(task:Task)=>taskVisibleToUser(task,user,leadership);
 const canEdit=(task:Task)=>taskManageAllowed(task,user,tenant);
 const rows=db.tasks.filter(task=>(!task.tenant_id||task.tenant_id===tenant.id)&&(!task.schoolSlug||task.schoolSlug===tenant.slug)&&(canEdit(task)||mine(task)));
 async function update(task:Task,status:TaskStatus){if(!canEdit(task)&&!mine(task)||busy)return;setBusy(task.id);try{const result=await submitOrQueue({kind:'task_update',data:{id:task.id,status}},task.title);if(!result.ok){toast.error(result.error);return;}toast.success(result.queued?w.queued:w.saved);}catch{toast.error(w.failed);}finally{setBusy(undefined);}}
 async function save(e:React.FormEvent){e.preventDefault();if(!user||!manage||saving)return;
   const people=recipients.filter(u=>selectedRecipients.includes(u.id)),department=departments.find(d=>d.id===form.departmentId);
   if(!form.title.trim()||!form.dueDate||(assignment==='user'?!people.length||people.length!==selectedRecipients.length:!department)||(form.eventId&&!db.events.some(e=>e.id===form.eventId))){toast.error(w.invalid);return;}
   if(assignment==='user'&&!people.length||assignment==='department'&&!department)return;
   setSaving(true);
   try {
     const {assigneeUserId:_user,departmentId:_department,...rest}=form;
     for (const person of assignment==='user'?people:[undefined]) {
     const data={...rest,id:uuid(),tenant_id:tenant.id,schoolSlug:tenant.slug,title:form.title.trim(),description:form.description.trim(),assigneeName:person?.fullName??department?.name??'',...(assignment==='user'&&person?{assigneeUserId:person.id}:{}),...(user.role==='education_head'&&user.departmentId?{departmentId:user.departmentId}:assignment==='department'&&department?{departmentId:department.id}:{})};
     const result=await submitOrQueue({kind:'task_create',data},data.title);
     if(!result.ok){toast.error(result.error);return;}
     if(person)setSelectedRecipients(ids=>ids.filter(id=>id!==person.id));
     toast.success(result.queued?w.queued:w.saved);
     }
     setOpen(false);setForm(blank());setSelectedRecipients([]);
   } catch {toast.error(w.failed);} finally {setSaving(false);}
 }
 return <RequirePerm perm="tasks.view"><div className="space-y-5 min-w-0">{!quick&&<>{manage&&<Fab label={t.actions.create} onClick={()=>{setForm(blank());setSelectedRecipients([]);setAssignment('user');setOpen(true);}}/>}<PageHeader title={w.tasks}/>{manage&&<Button className="tap" onClick={()=>{setForm(blank());setSelectedRecipients([]);setAssignment('user');setOpen(true);}}>{t.actions.create}</Button>}
 <div className="grid min-w-0 gap-4 lg:grid-cols-3">{statuses.map(status=><Panel key={status} title={<>{w[status]} ({rows.filter(x=>x.status===status).length})</>}><div className="space-y-3">{rows.filter(x=>x.status===status).length?rows.filter(x=>x.status===status).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).map(task=><article key={task.id} {...rowOpen(()=>setDetailId(task.id),task.title)} className="row-click min-w-0 space-y-1.5 rounded-xl border bg-background p-3 hover:border-brand/40"><div className="flex min-w-0 items-start gap-2"><h3 className="min-w-0 flex-1 break-words font-semibold text-navy">{task.title}</h3><StatusBadge status={task.priority} label={w[task.priority]}/></div><p className="truncate text-sm text-muted-foreground">{task.assigneeName}</p><p className={task.dueDate<todayIso()&&task.status!=='Completed'?'text-destructive text-sm':'text-sm text-muted-foreground'}>{w.due}: <DateText iso={task.dueDate}/>{task.dueDate<todayIso()&&task.status!=='Completed'&&<> · {w.overdue}</>}</p></article>):<EmptyState/>}</div></Panel>)}</div></>}
 {(()=>{const task=rows.find(x=>x.id===detailId);if(!task)return null;const late=task.dueDate<todayIso()&&task.status!=='Completed';return <Dialog open onOpenChange={o=>{if(!o)setDetailId(null);}}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle className="break-words">{task.title}</DialogTitle><DialogDescription>{w.taskDetail}</DialogDescription></DialogHeader><DialogBody className="space-y-5"><div className="flex flex-wrap gap-2"><StatusBadge status={task.status} label={w[task.status]}/><StatusBadge status={task.priority} label={`${w.priority}: ${w[task.priority]}`}/>{late&&<StatusBadge status="overdue" label={w.overdue}/>}</div>{task.description&&<p className="whitespace-pre-wrap break-words text-sm text-navy">{task.description}</p>}<DetailGrid items={[[w.assignee,task.assigneeName],[w.due,<DateText key="d" iso={task.dueDate}/>],[w.event,task.eventId?db.events.find(e=>e.id===task.eventId)?.title:null],[w.postedOn,<DateText key="c" iso={task.createdAt.slice(0,10)}/>]]}/><Field label={w.status} htmlFor={`task-detail-${task.id}`}><select id={`task-detail-${task.id}`} className="tap w-full rounded-xl border bg-background px-3" disabled={!!busy||(!canEdit(task)&&!mine(task))} value={task.status} onChange={e=>void update(task,e.target.value as TaskStatus)}>{statuses.map(s=><option key={s} value={s}>{w[s]}</option>)}</select></Field></DialogBody></SafeDialogContent></Dialog>;})()}
 <Dialog open={open} onOpenChange={setOpen}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{quick?.title??t.actions.create}</DialogTitle><DialogDescription>{w.tasks}</DialogDescription></DialogHeader><form className="flex min-h-0 flex-1 flex-col" onSubmit={save}><DialogBody className="space-y-4"><Field label={w.title} htmlFor="task-title"><Input id="task-title" className="tap" required value={form.title} onChange={e=>patch({title:e.target.value})}/></Field><Field label={w.body} htmlFor="task-description"><Textarea id="task-description" value={form.description} onChange={e=>patch({description:e.target.value})}/></Field><Field label={w.assignee} htmlFor="task-assignment"><select id="task-assignment" className="tap w-full rounded-md border bg-background px-3" value={assignment} onChange={e=>{setAssignment(e.target.value);setForm(f=>{const {assigneeUserId,departmentId,...rest}=f;return rest;});}}><option value="user">{w.assignee}</option><option value="department">{w.department}</option></select></Field><Field label={w.choose} htmlFor="task-recipient">{assignment==='user'?<div role="group" aria-label={w.choose} className="max-h-48 overflow-y-auto rounded-md border p-2">{recipients.map(person=><label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-2 py-2"><Checkbox checked={selectedRecipients.includes(person.id)} onCheckedChange={checked=>setSelectedRecipients(ids=>checked?[...ids,person.id]:ids.filter(id=>id!==person.id))}/><span className="min-w-0 break-words text-sm">{person.fullName}</span></label>)}</div>:<select id="task-recipient" required className="tap w-full min-w-0 rounded-md border bg-background px-3" value={form.departmentId??''} onChange={e=>patch({departmentId:e.target.value})}><option value="">{w.choose}</option>{departments.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field><Field label={w.due} htmlFor="task-due"><DateField id="task-due" value={form.dueDate} onChange={dueDate=>patch({dueDate})}/></Field><Field label={w.priority} htmlFor="task-priority"><select id="task-priority" className="tap w-full rounded-md border bg-background px-3" value={form.priority} onChange={e=>patch({priority:e.target.value as Task['priority']})}>{(['low','normal','high'] as const).map(p=><option key={p} value={p}>{w[p]}</option>)}</select></Field><Field label={w.event} htmlFor="task-event" optional><select id="task-event" className="tap w-full rounded-md border bg-background px-3" value={form.eventId??''} onChange={e=>{const id=e.target.value;setForm(f=>{const {eventId,...rest}=f;return id?{...rest,eventId:id}:rest;});}}><option value="">{w.none}</option>{db.events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></Field></DialogBody><DialogFooter className={safeDialog.footer}><Button type="button" variant="outline" onClick={()=>setOpen(false)}>{t.actions.cancel}</Button><Button type="submit" disabled={saving} className="tap">{t.actions.save}</Button></DialogFooter></form></SafeDialogContent></Dialog>
 </div></RequirePerm>;
}
