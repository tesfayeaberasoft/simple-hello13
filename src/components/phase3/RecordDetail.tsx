import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Printer, Pencil, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useDb } from '@/stores/db';
import { useTenantContext } from '@/context/tenant';
import { SchoolLogo } from '@/components/brand/SchoolLogo';
import { Button } from '@/components/ui/button';
import { Dialog, SafeDialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, safeDialog } from '@/components/common/AdaptiveDialog';
import { memberCardIdentity, safeMaterialUrl, messagePublished, audienceIncludes } from '@/lib/rules/phase3';
import { openDepartmentFile } from '@/lib/phase3-files';
import { submitOrQueue } from '@/lib/sync-queue';
import type { Phase3Record } from '@/types/phase3';
import { DateText } from '@/components/common/DateText';
import { p } from './config';

function MemberCard({record}:{record:Phase3Record}) {
  const db=useDb(),school=useTenantContext()?.school;
  const student=db.students.find(s=>s.id===record.memberId);
  const [qr,setQr]=useState('');
  const identity=student?memberCardIdentity(record,student):null;
  useEffect(()=>{let active=true;if(identity)void QRCode.toDataURL(identity.qr,{width:200,margin:1}).then(url=>{if(active)setQr(url);});return()=>{active=false;};},[identity?.qr]);
  if(!student||!identity)return null;
  const division=db.divisions.find(d=>d.id===student.division_id)?.name??db.classes.find(c=>c.id===student.classId)?.name??'';
  return <article className="member-id mx-auto w-full max-w-md overflow-hidden rounded-lg border-2 border-primary bg-card text-card-foreground"><header className="flex items-center gap-3 bg-sidebar p-4 text-sidebar-foreground"><SchoolLogo schoolId={school?.id??''} reference={school?.logo_url??''} className="h-12 w-12 shrink-0"/><div className="min-w-0"><h2 className="break-words text-base font-bold">{school?.schoolName??db.settings.schoolName}</h2><p className="text-xs">{p.idCard}</p></div></header><div className="flex gap-4 p-4">{student.photoUrl?<img src={student.photoUrl} alt={student.fullName} className="h-24 w-20 rounded-md object-cover"/>:<div className="grid h-24 w-20 shrink-0 place-items-center rounded-md bg-muted text-3xl font-bold">{student.fullName.slice(0,2)}</div>}<dl className="min-w-0 space-y-2 text-sm"><div><dt className="text-xs text-muted-foreground">{p.member}</dt><dd className="break-words font-bold">{student.fullName}</dd></div><div><dt className="text-xs text-muted-foreground">{p.idNumber}</dt><dd className="break-all font-semibold">{identity.number}</dd></div><div><dt className="text-xs text-muted-foreground">{p.division}</dt><dd className="break-words">{division}</dd></div></dl></div><footer className="flex items-center justify-between gap-3 border-t p-4"><div className="text-xs">{p.issued}<p><DateText iso={record.issueDate}/></p></div>{qr&&<img src={qr} alt={p.idNumber} className="h-20 w-20"/>}</footer></article>;
}
function DocumentContent({record}:{record:Phase3Record}) {
  const db=useDb(),school=useTenantContext()?.school;
  return <article className="space-y-5 break-words"><header className="flex items-center gap-3 border-b pb-4"><SchoolLogo schoolId={school?.id??''} reference={school?.logo_url??''} className="h-12 w-12"/><div className="min-w-0"><h2 className="break-words font-bold">{school?.schoolName??db.settings.schoolName}</h2><p className="text-sm">{record.title}</p></div></header><p className="whitespace-pre-wrap leading-relaxed">{record.body}</p><dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">{[[p.category,p.artsTypes[record.category as keyof typeof p.artsTypes]??p.documentTypes[record.category as keyof typeof p.documentTypes]??record.category],[p.location,record.location],[p.owner,db.users.find(u=>u.id===record.ownerId)?.fullName??db.students.find(s=>s.id===record.ownerId)?.fullName??''],[p.status,p.statuses[record.status]],[p.author,record.authorName],[p.version,record.kind==='document'?String(record.version):''],[p.progress,['program','rehearsal','practice'].includes(record.kind)?`${record.progress}%`:''],[p.linked,db.phase3Records.find(r=>r.id===record.linkedId)?.title??'']].filter(([,value])=>value).map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}{record.date&&<div><dt className="text-xs text-muted-foreground">{p.date}</dt><dd><DateText iso={record.date}/>{record.startTime&&` · ${record.startTime} — ${record.endTime}`}</dd></div>}{record.kind==='message'&&(()=>{const audience=db.users.filter(u=>u.active&&audienceIncludes(record,u,db.students,db.roleHolders));const read=audience.filter(u=>record.readBy.includes(u.id)).length;return <><div data-testid="message-read"><dt className="text-xs text-muted-foreground">{p.read}</dt><dd className="font-medium">{read}</dd></div><div><dt className="text-xs text-muted-foreground">{p.unread}</dt><dd className="font-medium">{Math.max(0,audience.length-read)}</dd></div></>;})()}{record.participantIds.length>0&&<div><dt className="text-xs text-muted-foreground">{p.participants}</dt><dd>{record.participantIds.map(id=>db.users.find(u=>u.id===id)?.fullName??db.students.find(s=>s.id===id)?.fullName).filter(Boolean).join('፣ ')}</dd></div>}</dl>{record.actions.length>0&&<section><h3 className="mb-3 font-bold">{p.agenda}</h3><ol className="space-y-3">{record.actions.map((a,i)=><li key={a.id} className="border-b pb-3"><h4 className="font-semibold">{i+1}. {a.title}</h4><p className="whitespace-pre-wrap">{a.resolution}</p><p className="text-sm">{db.users.find(u=>u.id===a.ownerId)?.fullName??db.students.find(s=>s.id===a.ownerId)?.fullName} · <DateText iso={a.deadline}/> · {p.statuses[a.status]}</p></li>)}</ol></section>}</article>;
}
export function RecordDetail({record,manage,onEdit,onClose}:{record:Phase3Record;manage:boolean;onEdit:()=>void;onClose:()=>void}) {
  const db=useDb(); const [printing,setPrinting]=useState(false),[busy,setBusy]=useState(false);
  useEffect(()=>{if(!printing)return;const done=()=>setPrinting(false);window.addEventListener('afterprint',done);const timer=setTimeout(()=>window.print(),250);return()=>{clearTimeout(timer);window.removeEventListener('afterprint',done);};},[printing]);
  const content=record.kind==='card'?<MemberCard record={record}/>:<DocumentContent record={record}/>;
  const file=async(key:string)=>{try{await openDepartmentFile(record.tenant_id,key);}catch(e){toast.error(e instanceof Error?e.message:p.fileError);}};
  const printable=['card','meeting','minutes','document'].includes(record.kind);
  return <><Dialog open onOpenChange={open=>{if(!open)onClose();}}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle className="break-words">{record.title}</DialogTitle><DialogDescription>{p.statuses[record.status]}</DialogDescription></DialogHeader><DialogBody className="space-y-5">{content}
  {record.kind==='media'&&record.status==='approved'&&record.url&&safeMaterialUrl(record.url)&&<a className="break-all text-primary underline" href={record.url} target="_blank" rel="noopener noreferrer">{p.url}</a>}
  {record.attachmentKey&&<Button variant="outline" onClick={()=>void file(record.attachmentKey)}><Download className="mr-2 h-4 w-4"/>{p.download}</Button>}
  {record.versions.length>0&&<section className="space-y-3"><h3 className="font-bold">{p.versions}</h3>{record.versions.map(v=><div key={v.version} className="border-t pt-3"><p>{p.version} {v.version} · <DateText iso={v.createdAt}/></p><p className="whitespace-pre-wrap break-words text-sm">{v.body}</p>{v.attachmentKey&&<Button variant="outline" onClick={()=>void file(v.attachmentKey)}>{p.download}</Button>}</div>)}</section>}
  </DialogBody><DialogFooter className={`${safeDialog.footer} flex-wrap`}>
    <Button variant="outline" onClick={onClose}>{p.close}</Button>{manage&&<Button variant="outline" onClick={onEdit}><Pencil className="mr-2 h-4 w-4"/>{p.edit}</Button>}{printable&&<Button onClick={()=>setPrinting(true)}><Printer className="mr-2 h-4 w-4"/>{p.print}</Button>}
    {manage&&record.kind==='message'&&record.status!=='published'&&<Button disabled={busy} onClick={async()=>{setBusy(true);const next={...record,status:'published' as const,updatedAt:new Date().toISOString()};const result=await submitOrQueue({kind:'phase3_save',data:{record:next}},record.title);if(result.ok){if(result.queued)db.savePhase3(next);toast.success(p.saved);onClose();}else toast.error(result.error);setBusy(false);}}>{p.publish}</Button>}
  </DialogFooter></SafeDialogContent></Dialog>{printing&&createPortal(<div className="phase3-print">{content}</div>,document.body)}</>;
}
