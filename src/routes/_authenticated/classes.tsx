import { rowOpen } from "@/components/common/clickable";
import { ChevronRight } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useDb } from "@/stores/db";
import { useCan, useCurrentUser } from "@/hooks/use-session";
import { RequirePerm } from "@/components/common/RequirePerm";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Field } from "@/components/common/Field";
import { DateField } from "@/components/common/DateField";
import { DateText } from "@/components/common/DateText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, SafeDialogContent, DialogBody, DialogFooter, safeDialog } from "@/components/common/AdaptiveDialog";
import { students as s } from "@/i18n/am/students";
import type { SchoolClass } from "@/types/models";
import { ACCENT } from "@/lib/accent";
import { DetailGrid } from "@/components/common/DetailGrid";
import { t } from "@/i18n";
import { canSaveClass } from "@/lib/rules/school-domain";
import { assignedClassesForTeacher, canAssignTeachers, classSchedule } from "@/lib/rules/education";
import { submitOrQueue } from "@/lib/sync-queue";
import { X } from "lucide-react";

export const Route = createFileRoute("/_authenticated/classes")({
  head: () => ({
    meta: [
      { title: "ክፍሎች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "description", content: "ክፍሎችና የተመደቡ መምህራን" },
      { property: "og:title", content: "ክፍሎች — ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { property: "og:description", content: "ክፍሎችና የተመደቡ መምህራን" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClassesPage,
});

const selectStyle="tap min-h-11 w-full min-w-0 rounded-xl border bg-background px-3";
export function ClassesPage() {
 const db=useDb();const user=useCurrentUser();const manage=useCan("classes.manage");const [busy,setBusy]=useState(false);const [year,setYear]=useState("");const [draft,setDraft]=useState<SchoolClass|null>(null);const [roster,setRoster]=useState("");
 const assignedIds=new Set(user?assignedClassesForTeacher(user,db.teachers,db.classes).map(c=>c.id):[]);
 const classes=db.classes.filter(c=>(!year||c.academicYearId===year)&&(user?.role!=="teacher"||assignedIds.has(c.id)));
 const scheduleFor=(id:string,fallback:string)=>db.lessonSchedules.filter(l=>l.classId===id).map(l=>`${t.phase2.education.days[l.day]} ${l.start}–${l.end}`).join("፣ ")||fallback;
 const count=(c:SchoolClass)=>db.students.filter(st=>st.enrollments.some(e=>e.classId===c.id&&e.academicYearId===c.academicYearId&&e.status==="enrolled"));
 const open=(c?:SchoolClass)=>setDraft(c?{...c,teacherIds:[...c.teacherIds],sublevels:[...(c.sublevels??[])]}:{id:"",name:"",level:"",sublevels:[],academicYearId:db.academicYears.find(y=>y.status==="active")?.id??"",teacherIds:[],room:"",schedule:"",color:"brand"});
 return <RequirePerm perm="classes.view"><div className="min-w-0 space-y-5"><PageHeader title={s.classes} description={s.classesDescription}/>{!manage&&<p className="text-sm text-muted-foreground">{s.chairOnly}</p>}<div className="flex flex-wrap items-end gap-3"><Field label={s.year}><select className={selectStyle} value={year} onChange={e=>setYear(e.target.value)}><option value="">{s.all}</option>{db.academicYears.map(y=><option key={y.id} value={y.id}>{y.name}</option>)}</select></Field>{manage&&<Button className="tap" onClick={()=>open()}>{s.addClass}</Button>}</div>
 {!classes.length&&<Panel><p>{s.empty}</p></Panel>}<div className="grid gap-4 md:grid-cols-2">{classes.map(c=><article key={c.id} {...rowOpen(()=>setRoster(c.id),c.name)} className="row-click flex min-w-0 flex-col gap-2 rounded-2xl border bg-card p-4 shadow-card hover:border-brand/40"><div className="flex min-w-0 items-start gap-2"><div className="min-w-0 flex-1"><h3 className="break-words font-semibold text-navy">{c.name}</h3><p className="break-words text-sm text-muted-foreground">{c.sublevels?.length?c.sublevels.map(l=>l.name).join("፣ "):s.noSublevels} · {scheduleFor(c.id,c.schedule)||s.noClassSchedule}</p></div><span className={`font-display text-xl font-bold ${ACCENT.brand.text}`} aria-label={s.count}>{count(c).length}</span><ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden/></div><p className="truncate text-sm text-navy">{db.users.filter(u=>c.teacherIds.includes(u.id)).map(u=>u.fullName).join("፣ ")||s.empty}</p></article>)}</div>
 <Dialog open={!!draft} onOpenChange={o=>{if(!o&&!busy)setDraft(null);}}><SafeDialogContent><DialogHeader className={safeDialog.header}><DialogTitle>{draft?.id?s.edit:s.addClass}</DialogTitle><DialogDescription>{s.classesDescription}</DialogDescription></DialogHeader>{draft&&manage&&<form className="flex min-h-0 flex-1 flex-col" onSubmit={async e=>{e.preventDefault();if(busy)return;if(!canSaveClass(db.classes,draft)||!db.academicYears.some(y=>y.id===draft.academicYearId&&y.status!=="closed")||!draft.teacherIds.every(id=>db.users.some(u=>u.id===id&&u.role==="teacher"&&u.active))){toast.error(s.invalid);return;}const previous=draft.id?db.classes.find(x=>x.id===draft.id):undefined;const record:SchoolClass={...draft,name:draft.name.trim(),schedule:previous?.schedule??"",id:draft.id||crypto.randomUUID(),sublevels:(draft.sublevels??[]).map(l=>({...l,name:l.name.trim()}))};setBusy(true);try{const r=await submitOrQueue({kind:"class_save",data:record},record.name);if(!r.ok){toast.error(r.error);return;}toast.success(r.queued?s.queued:s.success);setDraft(null);}catch{toast.error(s.failed);}finally{setBusy(false);}}}><DialogBody className="space-y-4"><Field label={s.className} htmlFor="class-name"><Input id="class-name" className="tap" required placeholder={s.classNameHint} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></Field><fieldset className="space-y-2"><legend className="font-medium">{s.sublevels}</legend><p className="text-sm text-muted-foreground">{s.sublevelsHint}</p>{(draft.sublevels??[]).map((l,i)=><div key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><Input aria-label={`${s.sublevelName} ${i+1}`} className="tap min-w-0" required value={l.name} onChange={e=>setDraft({...draft,sublevels:(draft.sublevels??[]).map(x=>x.id===l.id?{...x,name:e.target.value}:x)})}/><Button type="button" variant="ghost" size="icon" className="tap shrink-0" aria-label={s.removeSublevel} onClick={()=>setDraft({...draft,sublevels:(draft.sublevels??[]).filter(x=>x.id!==l.id)})}><X className="h-4 w-4" aria-hidden/></Button></div>)}<Button type="button" variant="outline" className="tap" onClick={()=>setDraft({...draft,sublevels:[...(draft.sublevels??[]),{id:crypto.randomUUID(),name:""}]})}>{s.addSublevel}</Button></fieldset><Field label={s.room} htmlFor="room"><Input id="room" className="tap" value={draft.room} onChange={e=>setDraft({...draft,room:e.target.value})}/></Field><Field label={s.year}><select disabled={!!draft.id} className={selectStyle} value={draft.academicYearId} onChange={e=>setDraft({...draft,academicYearId:e.target.value})}><option value="">{s.select}</option>{db.academicYears.filter(y=>y.status!=="closed"||y.id===draft.academicYearId).map(y=><option key={y.id} value={y.id}>{y.name}</option>)}</select></Field>{canAssignTeachers(user?.role)?<fieldset className="space-y-2"><legend>{s.teachers}</legend>{db.users.filter(u=>u.role==="teacher"&&u.active).map(u=><label key={u.id} className="tap flex min-h-11 items-center gap-3"><input type="checkbox" checked={draft.teacherIds.includes(u.id)} onChange={e=>setDraft({...draft,teacherIds:e.target.checked?[...draft.teacherIds,u.id]:draft.teacherIds.filter(id=>id!==u.id)})}/>{u.fullName}</label>)}</fieldset>:<div className="space-y-1.5 rounded-xl bg-accent p-3 text-sm text-navy"><p>{s.teachersByEducation}</p><p className="text-xs text-muted-foreground">{s.scheduleByEducation}</p></div>}</DialogBody><DialogFooter className={safeDialog.footer}><Button type="submit" className="tap" disabled={busy}>{s.save}</Button><Button type="button" variant="outline" className="tap" disabled={busy} onClick={()=>setDraft(null)}>{s.cancel}</Button></DialogFooter></form>}</SafeDialogContent></Dialog>
 {(()=>{const c=classes.find(x=>x.id===roster);if(!c)return null;const list=count(c);return <Dialog open onOpenChange={o=>{if(!o)setRoster("");}}><SafeDialogContent className="max-w-2xl" sheetClassName="max-w-2xl"><DialogHeader className={safeDialog.header}><DialogTitle>{c.name}</DialogTitle><DialogDescription>{s.classDetail}</DialogDescription></DialogHeader><DialogBody className="space-y-5"><DetailGrid items={[[s.sublevels,c.sublevels?.length?c.sublevels.map(l=>l.name).join("፣ "):s.noSublevels],[s.year,db.academicYears.find(y=>y.id===c.academicYearId)?.name],[s.count,String(list.length)],[s.room,c.room],[s.schedule,scheduleFor(c.id,c.schedule)||s.noClassSchedule],[s.teachers,db.users.filter(u=>c.teacherIds.includes(u.id)).map(u=>u.fullName).join("፣ "),"wide"]]}/><section data-testid="class-schedule" className="space-y-2 border-t pt-4"><h3 className="text-sm font-semibold text-navy">{s.classSchedule}</h3>{(()=>{const lessons=classSchedule(db.lessonSchedules,c.id,c.academicYearId);return lessons.length?<ul className="grid gap-2">{lessons.map(l=><li key={l.id} className="grid min-w-0 grid-cols-1 items-center gap-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_auto]"><span className="min-w-0"><span className="block break-words text-sm font-medium text-navy">{l.subject}</span><span className="block break-words text-xs text-muted-foreground">{c.sublevels?.find(x=>x.id===l.level_id)?.name??s.allLevels}{l.room?` · ${l.room}`:""}</span></span><span className="shrink-0 text-sm text-navy">{t.phase2.education.days[l.day]} · {l.start}–{l.end}</span></li>)}</ul>:<p className="text-sm text-muted-foreground">{s.noClassSchedule}</p>;})()}</section><section className="space-y-2 border-t pt-4"><h3 className="text-sm font-semibold text-navy">{s.roster} ({list.length})</h3>{list.length?<ul className="grid gap-2 sm:grid-cols-2">{list.map(st=><li key={st.id} className="flex min-w-0 items-center gap-3 rounded-xl border p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-brand-deep">{st.fullName.slice(0,1)}</span><span className="min-w-0"><span className="block truncate text-sm font-medium text-navy">{st.fullName}</span><span className="block text-xs text-muted-foreground">{st.code}</span></span></li>)}</ul>:<p className="text-sm text-muted-foreground">{s.empty}</p>}</section>{manage&&<div className="flex justify-end border-t pt-4"><Button className="tap" onClick={()=>{setRoster("");open(c);}}>{s.edit}</Button></div>}</DialogBody></SafeDialogContent></Dialog>;})()}
 </div></RequirePerm>;
}

