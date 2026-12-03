import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { t } from '@/i18n';
import { useDb } from '@/stores/db';
import { useCurrentUser } from '@/hooks/use-session';
import { submitOrQueue } from '@/lib/sync-queue';
import { phase3Error, messagePublished, audienceIncludes } from '@/lib/rules/phase3';
import { saveDepartmentFile } from '@/lib/phase3-files';
import { formatEthDate } from '@/lib/ethiopian-calendar';
import { ArtsParticipantPicker } from './ArtsParticipantPicker';
import type { Announcement } from '@/types/models';
import type { Phase3Record, Phase3Status, Audience, MeetingAction } from '@/types/phase3';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/common/Field';
import { DateField } from '@/components/common/DateField';
import { Dialog, SafeDialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, safeDialog } from '@/components/common/AdaptiveDialog';
import { selectClass } from '@/components/finance/ModuleUi';
import { p, actionLabels } from './config';

export function RecordEditor({initial,onClose}:{initial:Phase3Record;onClose:()=>void}) {
  const db=useDb(),user=useCurrentUser();
  const [record,setRecord]=useState<Phase3Record>(()=>({...initial,participantIds:Array.isArray(initial.participantIds)?[...new Set(initial.participantIds)]:[]})),[busy,setBusy]=useState(false),[file,setFile]=useState<File|null>(null);
  const change=<K extends keyof Phase3Record>(key:K,value:Phase3Record[K])=>setRecord(r=>({...r,[key]:value}));
  const kind=record.kind;
  const tenantId=db.tenantId??'school-baja',schoolSlug=db.tenantSlug??'baja';
  const tenantUsers=db.users.filter(u=>u.active&&u.tenantId===tenantId&&u.schoolSlug===schoolSlug);
  const tenantStudents=db.students.filter(s=>s.status==='active'&&s.tenantId===tenantId&&s.schoolSlug===schoolSlug);
  const people=[...tenantUsers.map(u=>({id:u.id,name:u.fullName})),...tenantStudents.filter(s=>!tenantUsers.some(u=>u.id===s.id)).map(s=>({id:s.id,name:s.fullName}))];
  const targets=record.targetType==='class'?db.classes:record.targetType==='division'?db.divisions.filter(d=>d.tenant_id===tenantId):record.targetType==='department'?db.departments.filter(d=>!db.tenantSlug||d.tenant_id===tenantId):record.targetType==='user'?tenantUsers.map(u=>({id:u.id,name:u.fullName})):[];
  const allPracticeClassesSelected=db.classes.length>0&&db.classes.every(c=>record.targetIds.includes(c.id));
  const linked=db.phase3Records.filter(r=>r.tenant_id===tenantId&&r.kind===(kind==='minutes'?'meeting':kind==='rehearsal'?'program':'song'));
  const statuses: Phase3Status[]=kind==='message'?['draft','published','scheduled']:kind==='song'||kind==='media'?['draft','approved']:['planned','active','completed'];
  const text=(key:'title'|'body'|'category'|'location'|'url',label:string,required=false,multiline=false)=><Field label={label} htmlFor={`p3-${key}`}>{multiline?<Textarea id={`p3-${key}`} value={record[key]} onChange={e=>change(key,e.target.value)} required={required} className="min-h-32"/>:<Input id={`p3-${key}`} value={record[key]} onChange={e=>change(key,e.target.value)} required={required} type={key==='url'?'url':'text'} />}</Field>;
  const date=(key:'date'|'issueDate',label:string)=><Field label={label} htmlFor={`p3-${key}`}><DateField id={`p3-${key}`} value={record[key]} onChange={v=>change(key,v)}/></Field>;
  const choose=(key:'ownerId'|'linkedId'|'memberId',label:string,options:{id:string;name:string}[],required=false)=><Field label={label} htmlFor={`p3-${key}`}><select id={`p3-${key}`} className={selectClass} value={record[key]} required={required} onChange={e=>{const value=e.target.value;change(key,value);if(key==='linkedId'&&kind==='minutes'){const meeting=db.phase3Records.find(r=>r.id===value);if(meeting)change('actions',meeting.actions.map(a=>({...a,id:crypto.randomUUID()})));}}}><option value="">{p.choose}</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>;
  function updateAction(id:string,patch:Partial<MeetingAction>) {change('actions',record.actions.map(a=>a.id===id?{...a,...patch}:a));}
  async function save(event:FormEvent) {
    event.preventDefault(); if(busy||!user)return;
    const tenantId=db.tenantId??initial.tenant_id;
    let next={...record,updatedAt:new Date().toISOString(),title:record.title.trim()};
    if(kind==='program'||kind==='rehearsal') {
      const validIds=new Set([...tenantUsers.map(person=>person.id),...tenantStudents.map(student=>student.id)]);
      const selectedIds=[...new Set(next.participantIds)];
      if(!selectedIds.length){toast.error(p.participantsRequired);return;}
      if(selectedIds.some(id=>!validIds.has(id))){toast.error(t.phase3.invalid);return;}
      next={...next,ownerId:'',participantIds:selectedIds};
    }
    const error=phase3Error({...next,...(file?{attachmentKey:`ssms-file:${encodeURIComponent(tenantId)}:pending`}:{})},db.phase3Records,tenantId,user,db.students,db.users,db.roleHolders);
    if(error){toast.error(error);return;}
    const existingArtsEvent=(kind==='program'||kind==='rehearsal')?db.phase3Records.find(existing=>existing.id===initial.id&&existing.tenant_id===tenantId&&existing.kind===kind):undefined;
    const isNewArtsEvent=(kind==='program'||kind==='rehearsal')&&!existingArtsEvent;
    const previouslySelectedIds=existingArtsEvent?.participantIds??(initial.tenant_id===tenantId?initial.participantIds:[]);
    const previouslyNotifiedIds=db.announcements.filter(announcement=>announcement.tenant_id===tenantId&&announcement.schoolSlug===schoolSlug&&announcement.eventId===initial.id&&announcement.targetType==='user').flatMap(announcement=>announcement.targetIds);
    const addedParticipantIds=isNewArtsEvent?next.participantIds:[...new Set(next.participantIds.filter(id=>!previouslySelectedIds.includes(id)&&!previouslyNotifiedIds.includes(id)))];
    const eventAnnouncement:Announcement|undefined=(isNewArtsEvent||addedParticipantIds.length>0)?{
      id:crypto.randomUUID(),tenant_id:tenantId,schoolSlug,eventId:next.id,title:next.title,
      body:[next.body.trim(),`${p.date}: ${formatEthDate(next.date)}`,`${p.location}: ${next.location}`,kind==='rehearsal'?`${p.startTime}: ${next.startTime} · ${p.endTime}: ${next.endTime}`:'',next.category?`${p.category}: ${p.artsTypes[next.category as keyof typeof p.artsTypes]??next.category}`:''].filter(Boolean).join('\\n'),
      priority:'normal',targetType:'user',targetIds:addedParticipantIds,authorId:user.id,authorName:user.fullName,createdAt:next.createdAt,readBy:[user.id],
    }:undefined;
    if(eventAnnouncement){const validation=db.validateAnnouncement(eventAnnouncement);if(!validation.ok){toast.error(validation.error);return;}}
    setBusy(true);
    try {
      if(file)next={...next,attachmentKey:await saveDepartmentFile(tenantId,record.id,file)};
      // A scheduled row due now is a published edit, not a newly scheduled past message.
      const outcome=await submitOrQueue({kind:'phase3_save',data:{record:next}},next.title);
      if(!outcome.ok){toast.error(outcome.error);return;}
      if(outcome.queued) { const result=useDb.getState().savePhase3(next);if(!result.ok){toast.error(result.error);return;} }
      if(eventAnnouncement){const announcementOutcome=await submitOrQueue({kind:'announcement_save',data:{announcement:eventAnnouncement}},eventAnnouncement.title);if(!announcementOutcome.ok){toast.error(announcementOutcome.error);return;}}
      toast.success(outcome.queued?p.queued:p.saved);onClose();
    } catch(error) {toast.error(error instanceof Error?error.message:p.fileError);} finally {setBusy(false);}
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{actionLabels[kind]}</DialogTitle><DialogDescription>{p[kind==='message'?'audience':kind==='card'?'idCard':'body']}</DialogDescription></DialogHeader><form onSubmit={e=>void save(e)} className="flex min-h-0 flex-1 flex-col"><DialogBody className="space-y-4">
    {text('title',p.title,true)}
    {kind!=='card'&&text('body',kind==='song'?p.lyrics:p.body,['song','message','minutes'].includes(kind),true)}
    {['song','media','program','document'].includes(kind)&&(kind==='program'||kind==='document'?<Field label={p.category}><select className={selectClass} aria-label={p.category} value={record.category} onChange={e=>change('category',e.target.value)}><option value="">{p.choose}</option>{Object.entries(kind==='program'?p.artsTypes:p.documentTypes).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>:text('category',p.category,true))}
    {['practice','rehearsal','meeting','program'].includes(kind)&&<div className="grid gap-4 sm:grid-cols-2">{date('date',p.date)}{text('location',p.location,true)}{kind!=='program'&&<>{(['startTime','endTime'] as const).map(key=><Field key={key} label={p[key]} htmlFor={`p3-${key}`}><Input id={`p3-${key}`} type="time" required value={record[key]} onChange={e=>change(key,e.target.value)}/></Field>)}</>}</div>}
    {kind==='practice'&&<Field label={p.classTarget}><div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2"><label className="flex min-h-11 items-center gap-3 px-2"><Checkbox checked={allPracticeClassesSelected} disabled={!db.classes.length} onCheckedChange={checked=>{change('targetType','class');change('targetIds',checked?db.classes.map(c=>c.id):[]);}}/><span className="text-sm font-medium">{p.allClasses}</span></label>{db.classes.length?db.classes.map(c=><label key={c.id} className="flex min-h-11 items-center gap-3 px-2"><Checkbox checked={record.targetIds.includes(c.id)} onCheckedChange={checked=>{change('targetType','class');change('targetIds',checked?[...new Set([...record.targetIds,c.id])]:record.targetIds.filter(id=>id!==c.id));}}/><span className="min-w-0 break-words text-sm">{c.name}</span></label>):<p className="px-2 py-2 text-sm text-muted-foreground">{p.noClasses}</p>}</div></Field>}
    {kind==='meeting'&&<>{choose('ownerId',p.owner,people,true)}<Field label={p.participants}><div className="max-h-48 overflow-y-auto rounded-lg border p-2">{people.map(o=><label key={o.id} className="flex min-h-11 items-center gap-3 px-2"><Checkbox checked={record.participantIds.includes(o.id)} onCheckedChange={checked=>change('participantIds',checked?[...record.participantIds,o.id]:record.participantIds.filter(id=>id!==o.id))}/><span className="min-w-0 break-words text-sm">{o.name}</span></label>)}</div></Field></>}
    {(kind==='program'||kind==='rehearsal')&&<ArtsParticipantPicker users={db.users} students={db.students} teachers={db.teachers} roleHolders={db.roleHolders} classes={db.classes} tenantId={tenantId} schoolSlug={schoolSlug} selectedIds={record.participantIds} onChange={ids=>change('participantIds',ids)}/>}
    {['practice','media','rehearsal','minutes'].includes(kind)&&choose('linkedId',p.linked,linked.map(r=>({id:r.id,name:r.title})),kind==='minutes'||kind==='rehearsal')}
    {['song','media','document'].includes(kind)&&<>{text('url',p.url)}<Field label={p.upload} htmlFor="p3-file"><Input id="p3-file" type="file" accept={kind==='media'?'audio/*,video/*':'.pdf,.txt,.doc,.docx,image/*'} onChange={e=>setFile(e.target.files?.[0]??null)}/></Field></>}
    {kind==='document'&&<>{choose('memberId',p.member,db.students.map(s=>({id:s.id,name:s.fullName})))}<label className="flex min-h-11 items-center gap-3"><Checkbox checked={record.confidential} onCheckedChange={v=>change('confidential',v===true)}/>{p.confidential}</label></>}
    {kind==='card'&&<>{choose('memberId',p.member,db.students.map(s=>({id:s.id,name:`${s.fullName} · ${s.code}`})),true)}{date('issueDate',p.issued)}</>}
    {kind!=='card'&&<Field label={p.status} htmlFor="p3-status"><select id="p3-status" className={selectClass} value={record.status} onChange={e=>change('status',e.target.value as Phase3Status)}>{statuses.map(status=><option key={status} value={status}>{p.statuses[status]}</option>)}</select></Field>}
    {['practice','rehearsal','program'].includes(kind)&&<Field label={`${p.progress} · ${record.progress}%`} htmlFor="p3-progress"><Input id="p3-progress" type="number" min={0} max={100} required value={record.progress} onChange={e=>change('progress',Number(e.target.value))}/></Field>}
    {kind==='message'&&<><Field label={p.audience} htmlFor="p3-audience"><select id="p3-audience" className={selectClass} value={record.targetType} onChange={e=>{change('targetType',e.target.value as Audience);change('targetIds',[]);}}>{Object.entries(p.audiences).filter(([id])=>id!=='division'||record.targetType==='division').map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>{['class','division','department','user'].includes(record.targetType)&&<Field label={p.targetIds}><div className="space-y-2">{targets.map(o=><label className="flex min-h-11 items-center gap-3" key={o.id}><Checkbox checked={record.targetIds.includes(o.id)} onCheckedChange={v=>change('targetIds',v?[...new Set([...record.targetIds,o.id])]:record.targetIds.filter(id=>id!==o.id))}/>{o.name}</label>)}</div></Field>}{record.status==='scheduled'&&<div className="grid gap-4 sm:grid-cols-2">{date('date',p.date)}<Field label={p.startTime} htmlFor="p3-startTime"><Input id="p3-startTime" type="time" required value={record.startTime} onChange={e=>change('startTime',e.target.value)}/></Field></div>}</>}
    {(kind==='meeting'||kind==='minutes')&&<section className="space-y-3"><h3 className="font-semibold">{p.agenda}</h3>{record.actions.map((a,index)=><fieldset key={a.id} className="min-w-0 space-y-3 border-l-2 border-primary pl-3"><legend className="text-sm font-semibold">{index+1}</legend><Field label={p.title} htmlFor={`action-${a.id}`}><Input id={`action-${a.id}`} required value={a.title} onChange={e=>updateAction(a.id,{title:e.target.value})}/></Field><Field label={p.owner}><select aria-label={`${p.owner} ${index+1}`} required className={selectClass} value={a.ownerId} onChange={e=>updateAction(a.id,{ownerId:e.target.value})}><option value="">{p.choose}</option>{people.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field><Field label={p.deadline}><DateField value={a.deadline} onChange={v=>updateAction(a.id,{deadline:v})}/></Field><Field label={p.resolution}><Textarea value={a.resolution} onChange={e=>updateAction(a.id,{resolution:e.target.value})}/></Field><label className="flex min-h-11 items-center gap-3"><Checkbox checked={a.status==='completed'} onCheckedChange={v=>updateAction(a.id,{status:v?'completed':'planned'})}/>{p.statuses.completed}</label><Button type="button" variant="outline" size="icon" title={p.remove} aria-label={p.remove} onClick={()=>change('actions',record.actions.filter(x=>x.id!==a.id))}><Trash2 className="h-4 w-4"/></Button></fieldset>)}<Button type="button" variant="outline" onClick={()=>change('actions',[...record.actions,{id:crypto.randomUUID(),title:'',ownerId:'',deadline:'',resolution:'',status:'planned'}])}><Plus className="mr-2 h-4 w-4"/>{p.addAction}</Button></section>}
  </DialogBody><DialogFooter className={safeDialog.footer}><Button type="button" variant="outline" disabled={busy} onClick={onClose}>{p.cancel}</Button><Button type="submit" disabled={busy}>{busy?p.saving:p.save}</Button></DialogFooter></form></SafeDialogContent></Dialog>;
}
