import { useQuickDone, type Quick } from "@/components/quick/quick";
import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useDb } from "@/stores/db";
import { useCurrentUser, useCan } from "@/hooks/use-session";
import { PageHeader } from "@/components/common/PageHeader";
import { RequirePerm } from "@/components/common/RequirePerm";
import { Field } from "@/components/common/Field";
import { DateText } from "@/components/common/DateText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, SafeDialogContent, DialogBody, DialogFooter, safeDialog, DialogHeader, DialogTitle, DialogDescription } from "@/components/common/AdaptiveDialog";
import type { Announcement, AnnouncementTargetType } from "@/types/models";
import type { Audience } from "@/types/phase3";
import { announcementInWorkspace, announcementRecipientCategories, announcementTargetsUser, searchScopedStudents } from "@/lib/rules/announcements";
import { audienceIncludes, phase3AnnouncementInWorkspace } from "@/lib/rules/phase3";
import { leadershipScopeFor, workspaceAssignments } from "@/lib/rules/department-workspace";
import { assignmentPermissions } from "@/lib/rules/leadership-assignments";
import { useMyLeadership } from "@/components/leadership/use-my-leadership";
import { todayIso } from "@/lib/ethiopian-calendar";
import { submitOrQueue } from "@/lib/sync-queue";
import { Checkbox } from "@/components/ui/checkbox";
import { DetailGrid } from "@/components/common/DetailGrid";
import { StatusBadge } from "@/components/common/StatusBadge";
import { rowOpen } from "@/components/common/clickable";
import { CalendarDays, ChevronRight, Inbox, Megaphone, Plus, Search } from "lucide-react";


type AnnouncementEntry = Omit<Pick<Announcement, "id" | "tenant_id" | "schoolSlug" | "title" | "body" | "priority" | "targetType" | "targetIds" | "authorId" | "authorName" | "createdAt" | "readBy">, "targetType"> & {
 source: "announcement" | "phase3";
 schedule?: { date: string; startTime: string; endTime: string; location: string };
 targetType: AnnouncementTargetType | Audience;
};

export function AnnouncementsPage({quick,departmentId}:{quick?:Quick;departmentId?:string}={}){
 const db=useDb(), user=useCurrentUser(); const all=useCan('announcements.create_all'), dept=useCan('announcements.create_department');
 const {active:activeLeadership}=useMyLeadership();
 const tenantId=db.tenantId??"school-baja", schoolSlug=db.tenantSlug??"baja";
 const holders=workspaceAssignments(db.leadershipAssignments,db.leadershipPositions,db.roleHolders);
 const leadership=leadershipScopeFor(user,holders,db.departments,tenantId,todayIso(),db.leadershipPolicies);
 const selectedAssignment=departmentId?activeLeadership.find(holder=>holder.departmentId===departmentId&&assignmentPermissions(holder,db.departments).includes('communication.announcements.manage')):undefined;
 const leadershipMode=user?.role==='student'&&!!selectedAssignment;
 const workspace=user?.role==='student'?(leadershipMode?'leadership':'student'):'standard';
 const viewLeadership=leadershipMode&&selectedAssignment?leadershipScopeFor(user,[selectedAssignment],db.departments,tenantId,todayIso(),db.leadershipPolicies):leadership;
 const announcementAssignments=(leadershipMode&&selectedAssignment?[selectedAssignment]:activeLeadership).filter(holder=>assignmentPermissions(holder,db.departments).includes('communication.announcements.manage'));
 const publishDepartmentIds=[...new Set([...(dept&&user?.departmentId?[user.departmentId]:[]),...announcementAssignments.map(holder=>holder.departmentId).filter((id):id is string=>!!id)])];
 const [open,setOpen]=useState(quick?.action==='announcement'), [readFilter,setReadFilter]=useState<'all'|'read'|'unread'>('all'), [detailId,setDetailId]=useState<string|null>(null), [direction,setDirection]=useState<'received'|'sent'>('received');
 const [title,setTitle]=useState(''),[body,setBody]=useState(''),[urgent,setUrgent]=useState(false),[target,setTarget]=useState<AnnouncementTargetType>(all?'all':'department'),[targetIds,setTargetIds]=useState<string[]>(publishDepartmentIds),[studentQuery,setStudentQuery]=useState(''),[search,setSearch]=useState('');
 const w=t.workspace;
 useQuickDone(quick,open);
 if(!user)return null;
 const scopedUsers=db.users.filter(candidate=>candidate.active&&(db.tenantSlug?candidate.tenantId===tenantId&&(!candidate.schoolSlug||candidate.schoolSlug===schoolSlug):(!candidate.tenantId||candidate.tenantId===tenantId)));
 const studentLeadershipInbox=workspace==='student'&&!all&&!dept&&publishDepartmentIds.length===0&&activeLeadership.length>0;
 const relevant:AnnouncementEntry[]=[
   ...db.announcements.filter(a=>announcementInWorkspace(a,user,db.students,db.classes,tenantId,schoolSlug,viewLeadership,workspace,studentLeadershipInbox)).map(a=>({...a,source:"announcement" as const})),
   ...db.phase3Records.filter(record=>phase3AnnouncementInWorkspace(record,user,db.students,holders,tenantId,new Date().toISOString(),viewLeadership,workspace,studentLeadershipInbox)).map(record=>({id:record.id,title:record.title,body:record.kind==='practice'?'':record.body,priority:'normal' as const,targetType:record.targetType,targetIds:record.targetIds,authorId:record.authorId,authorName:record.authorName,createdAt:record.createdAt,readBy:record.readBy,source:'phase3' as const,...(record.kind==='practice'?{schedule:{date:record.date,startTime:record.startTime,endTime:record.endTime,location:record.location}}:{})}))
 ];
 const canPublish=workspace!=='student'&&(all||publishDepartmentIds.length>0);
 const sentRows=relevant.filter(entry=>entry.authorId===user.id);
 const receivedRows=workspace==='leadership'?relevant.filter(entry=>entry.authorId!==user.id):relevant.filter(entry=>entry.authorId!==user.id||(entry.source==='announcement'?announcementTargetsUser(entry as Announcement,user,db.students,db.classes,tenantId,schoolSlug,leadership):user.tenantId===tenantId&&user.schoolSlug===schoolSlug&&db.phase3Records.some(record=>record.id===entry.id&&record.tenant_id===tenantId&&audienceIncludes(record,user,db.students,holders,leadership))));
 const directionRows=canPublish?(direction==='sent'?sentRows:receivedRows):relevant;
 const rows=directionRows.filter(a=>readFilter==='all'||(readFilter==='read'?a.readBy.includes(user.id):!a.readBy.includes(user.id))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 const needle=search.trim().toLowerCase();
 const shown=needle?rows.filter(a=>`${a.title} ${a.body} ${a.authorName}`.toLowerCase().includes(needle)):rows;
 const studentOptions=searchScopedStudents(db.students,tenantId,schoolSlug,studentQuery);
 const recipientOptions=target==='department'?db.departments.filter(d=>(db.tenantSlug?d.tenant_id===tenantId:(!d.tenant_id||d.tenant_id===tenantId))&&(all||publishDepartmentIds.includes(d.id))).map(d=>({id:d.id,name:d.name})):target==='class'?db.classes.map(c=>({id:c.id,name:c.name})):target==='role'?[...new Set(scopedUsers.map(candidate=>candidate.role))].map(role=>({id:role,name:t.roles[role]})):target==='user'?studentOptions.map(student=>({id:student.id,name:student.fullName})):[];
 const recipientCategories: {type:AnnouncementTargetType;label:string}[]=announcementRecipientCategories(all).map(category=>({type:category==='student'?'user':category,label:category==='student'?w.selectStudent:w[category]}));
 const readFilters:Array<{key:'all'|'read'|'unread';label:string}>=[{key:'all',label:w.all},...(leadershipMode?[{key:'read' as const,label:w.readFilter}]:[]),{key:'unread',label:w.unread}];
 const openPublisher=()=>{setTarget(all?'all':'department');setTargetIds(publishDepartmentIds);setStudentQuery('');setOpen(true);};
 async function submit(e:React.FormEvent){e.preventDefault();if(!user||!canPublish)return;
   const recipients=target==='all'?[]:!all&&target==='department'?publishDepartmentIds:targetIds;
   if(!title.trim()||!body.trim()||(target!=='all'&&!recipients.length)){toast.error(w.invalid);return;}
   const announcement:Announcement={id:crypto.randomUUID(),tenant_id:tenantId,schoolSlug,title:title.trim(),body:body.trim(),priority:urgent?'urgent':'normal',targetType:target,targetIds:recipients,...(target==='department'&&recipients.length===1?{departmentId:recipients[0]}:{}),authorId:user.id,authorName:user.fullName,createdAt:new Date().toISOString(),readBy:[user.id]};
   const validation=db.validateAnnouncement(announcement);if(!validation.ok){toast.error(validation.error);return;}
   try{const outcome=await submitOrQueue({kind:'announcement_save',data:{announcement}},announcement.title);if(!outcome.ok){toast.error(outcome.error);return;}toast.success(outcome.queued?w.queued:w.saved);setOpen(false);setTitle('');setBody('');setUrgent(false);setTargetIds([]);setStudentQuery('');}catch{toast.error(w.failed);}
 }
 async function markRead(entry:AnnouncementEntry){
   if(entry.source==='phase3'){
     const outcome=await submitOrQueue({kind:'phase3_read',data:{id:entry.id}},entry.title);
     if(!outcome.ok){toast.error(outcome.error);return;}
     const result=db.markPhase3Read(entry.id);if(!result.ok){toast.error(result.error);return;}
   }else{
     const result=db.markAnnouncementRead(entry.id);if(!result.ok){toast.error(result.error);return;}
   }
   toast.success(w.saved);
 }
 return <RequirePerm perm="announcements.view"><div className="space-y-5 min-w-0">
 {!quick&&<><PageHeader title={w.announcements}/>
   <section className="min-w-0 space-y-3 rounded-2xl border bg-card p-3 shadow-card sm:p-4">
     <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:justify-between">
       {canPublish?<div data-testid="announcement-primary-tabs" role="group" aria-label={w.announcements} className="flex min-w-0 gap-1 overflow-x-auto rounded-xl bg-muted p-1">{([{key:'received' as const,label:leadershipMode?w.leadershipReceived:w.received,count:receivedRows.length},{key:'sent' as const,label:leadershipMode?w.leadershipSent:w.sent,count:sentRows.length}]).map(tab=><Button key={tab.key} type="button" size="sm" aria-pressed={direction===tab.key} variant={direction===tab.key?'default':'ghost'} className="tap shrink-0 rounded-lg" onClick={()=>setDirection(tab.key)}>{tab.label}<span className="ms-1 rounded-full bg-background/25 px-2 py-0.5 text-xs tabular-nums" aria-label={`${tab.count}`}>{tab.count}</span></Button>)}</div>:<p className="min-w-0 text-sm text-muted-foreground"><span className="font-semibold text-navy tabular-nums">{relevant.filter(a=>!a.readBy.includes(user.id)).length}</span> {w.unreadSummary}</p>}
       {canPublish&&<Button data-testid="announcement-publish" className="tap shrink-0 gap-2 bg-emerald-600 text-white hover:bg-emerald-700" onClick={openPublisher}><Plus className="h-4 w-4" aria-hidden/>{w.publish}</Button>}
     </div>
     <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
       <div data-testid="announcement-filters" role="group" aria-label={w.announcements} className="flex shrink-0 flex-wrap gap-2">{readFilters.map(filter=><Button key={filter.key} type="button" aria-pressed={readFilter===filter.key} variant="ghost" className={`tap h-8 rounded-full px-3 text-xs ${readFilter===filter.key?'bg-slate-950 text-white hover:bg-slate-900':'bg-slate-200 text-slate-800 hover:bg-slate-300'}`} onClick={()=>setReadFilter(filter.key)}>{filter.label}</Button>)}</div>
       <div className="relative min-w-0 sm:ms-auto sm:w-72"><Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden/><Input type="search" aria-label={w.searchAnnouncements} placeholder={w.searchAnnouncements} value={search} onChange={e=>setSearch(e.target.value)} className="tap h-9 ps-9"/></div>
     </div>
   </section>
   {shown.length?<div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map(entry=>{const read=entry.readBy.includes(user.id);const urgentEntry=entry.priority==='urgent';const entryKey=`${entry.source}:${entry.id}`;return <article key={entryKey} {...rowOpen(()=>setDetailId(entryKey),entry.title)} className={`row-click relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl border bg-card p-4 shadow-card transition-colors hover:border-brand/40 ${urgentEntry?'border-s-4 border-s-destructive':read?'':'border-s-4 border-s-brand'}`}>
     <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${urgentEntry?'bg-destructive/10 text-destructive':'bg-accent text-brand-deep'}`}>{entry.schedule?<CalendarDays className="h-4 w-4" aria-hidden/>:<Megaphone className="h-4 w-4" aria-hidden/>}</span><div className="min-w-0"><h3 className={`break-words leading-snug text-navy ${read?'font-semibold':'font-bold'}`}>{entry.title}</h3><p className="mt-0.5 truncate text-xs text-muted-foreground">{entry.authorName} · <DateText iso={entry.createdAt}/></p></div><ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden/></div>
     {entry.schedule?<p className="text-sm text-muted-foreground"><DateText iso={entry.schedule.date}/> · {entry.schedule.startTime}–{entry.schedule.endTime} · {entry.schedule.location}</p>:<p className="line-clamp-2 break-words text-sm leading-relaxed text-muted-foreground">{entry.body}</p>}
     <div className="mt-auto flex flex-wrap items-center gap-2 text-xs"><StatusBadge status={entry.priority} label={urgentEntry?w.urgent:w.normal}/>{!read&&<StatusBadge tone="info" label={w.unread}/>}</div></article>;})}</div>:<div className="rounded-2xl border border-dashed bg-card p-8 text-center"><span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-accent text-brand-deep"><Inbox className="h-6 w-6" aria-hidden/></span><p className="font-semibold text-navy">{w.noAnnouncements}</p><p className="mt-1 text-sm text-muted-foreground">{w.noAnnouncementsHint}</p></div>}</>}
   {(()=>{const entry=relevant.find(item=>`${item.source}:${item.id}`===detailId);if(!entry)return null;const read=entry.readBy.includes(user.id);const audienceLabel=entry.source==='phase3'?t.phase3.audiences[entry.targetType as Audience]:w[entry.targetType as AnnouncementTargetType];const recipientSummary=entry.targetType==='all'?w.all:entry.targetIds.map(id=>entry.targetType==='role'?t.roles[id as keyof typeof t.roles]:entry.targetType==='department'?db.departments.find(row=>row.tenant_id===tenantId&&row.id===id)?.name:entry.targetType==='class'?db.classes.find(row=>row.id===id)?.name:entry.targetType==='user'?(scopedUsers.find(row=>row.id===id)?.fullName??db.students.find(row=>row.id===id&&row.tenantId===tenantId&&row.schoolSlug===schoolSlug)?.fullName):t.phase3.audiences[entry.targetType as Audience]).filter((name):name is string=>!!name).join('፣ ')||audienceLabel;return <Dialog open onOpenChange={isOpen=>{if(!isOpen)setDetailId(null);}}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle className="break-words">{entry.title}</DialogTitle><DialogDescription>{w.announcementDetail}</DialogDescription></DialogHeader><DialogBody className="space-y-5"><div className="flex flex-wrap gap-2"><StatusBadge status={entry.priority} label={entry.priority==='urgent'?w.urgent:w.normal}/><StatusBadge tone="navy" label={`${w.audience}: ${audienceLabel}`}/>{read&&<StatusBadge tone="muted" label={w.read}/>}</div>{entry.schedule?<p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-navy"><DateText iso={entry.schedule.date}/> · {entry.schedule.startTime}–{entry.schedule.endTime} · {entry.schedule.location}</p>:<p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-navy">{entry.body}</p>}{entry.authorId===user.id&&<div className="space-y-1 rounded-xl border bg-muted/30 p-3"><p className="text-xs font-medium text-muted-foreground">{w.audience}</p><p className="break-words text-sm text-navy">{recipientSummary}</p></div>}<DetailGrid items={[[w.author,entry.authorName],[w.postedOn,<DateText key="d" iso={entry.createdAt}/>],...(entry.authorId===user.id?[[w.readers,String(entry.readBy.length)] as [string,string]]:[])]}/></DialogBody>{!read&&<DialogFooter className={safeDialog.footer}><Button className="tap" onClick={()=>void markRead(entry)}>{w.markRead}</Button></DialogFooter>}</SafeDialogContent></Dialog>;})()}
   <Dialog open={open} onOpenChange={setOpen}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{quick?.title??w.publish}</DialogTitle><DialogDescription>{w.composeHint}</DialogDescription></DialogHeader><form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><DialogBody className="space-y-4"><Field label={w.title} htmlFor="announcement-title"><Input id="announcement-title" className="tap" required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></Field><Field label={w.body} htmlFor="announcement-body"><Textarea id="announcement-body" rows={5} className="min-h-32 resize-y" required value={body} onChange={e=>setBody(e.target.value)}/></Field><Field label={w.audience} htmlFor="announcement-target"><select id="announcement-target" className="tap h-11 w-full rounded-lg border bg-background px-3 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" value={target} onChange={e=>{const next=e.target.value as AnnouncementTargetType;setTarget(next);setTargetIds(!all&&next==='department'?publishDepartmentIds:[]);setStudentQuery('');}}>{recipientCategories.map(option=><option key={option.type} value={option.type}>{option.label}</option>)}</select></Field>{target==='user'&&<Field label={w.searchStudents} htmlFor="announcement-student-search"><Input id="announcement-student-search" type="search" className="tap" placeholder={w.searchStudents} value={studentQuery} onChange={e=>setStudentQuery(e.target.value)}/></Field>}{target!=='all'&&<Field label={target==='user'?w.selectStudent:w.choose}><div className="max-h-48 space-y-1 overflow-y-auto overscroll-contain rounded-lg border p-2">{recipientOptions.length?recipientOptions.map(option=><label key={option.id} className="flex min-h-11 items-center gap-3 px-2"><Checkbox checked={target==='department'&&!all?true:targetIds.includes(option.id)} disabled={target==='department'&&!all} onCheckedChange={checked=>setTargetIds(checked?[...new Set([...targetIds,option.id])]:targetIds.filter(id=>id!==option.id))}/><span className="min-w-0 break-words text-sm">{option.name}</span></label>):<p className="px-2 py-2 text-sm text-muted-foreground">{w.noRecipients}</p>}</div></Field>}<label className={`tap flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${urgent?'border-destructive/50 bg-destructive/5':'bg-muted/30'}`}><input type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--destructive)]" checked={urgent} onChange={e=>setUrgent(e.target.checked)}/><span className="min-w-0"><span className="block text-sm font-semibold text-navy">{w.urgent}</span><span className="block text-xs text-muted-foreground">{w.priorityHint}</span></span></label></DialogBody><DialogFooter className={safeDialog.footer}><Button type="button" variant="outline" onClick={()=>setOpen(false)}>{t.actions.cancel}</Button><Button type="submit" className="tap bg-emerald-600 text-white hover:bg-emerald-700">{w.publish}</Button></DialogFooter></form></SafeDialogContent></Dialog>
 </div></RequirePerm>;
}
