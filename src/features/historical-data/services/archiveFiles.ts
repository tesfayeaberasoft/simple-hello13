import { get, set, del } from "idb-keyval";
import { t } from "@/i18n";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { archiveFileKey, archiveVisible } from "../rules/part2Rules";
import type { ArchiveDocument, HistoryWriteContext } from "../types/part2";

function stillSignedIn(ctx: HistoryWriteContext) {
  const session=useAuth.getState(), db=useDb.getState();
  return !!session.token && session.userId===ctx.userId && session.tenantSlug===ctx.schoolSlug && db.tenantId===ctx.tenantId && db.users.some(u=>u.id===ctx.userId && u.active && u.role===ctx.role && u.tenantId===ctx.tenantId);
}
export async function saveArchiveFile(doc: ArchiveDocument, file: File, ctx: HistoryWriteContext) {
  if(!stillSignedIn(ctx) || !archiveVisible(doc,ctx)) throw new Error(t.history.errors.denied);
  if(!["application/pdf","image/png","image/jpeg","image/webp"].includes(file.type)) throw new Error(t.history.document.invalidFile);
  if(file.size<=0 || file.size>15*1024*1024) throw new Error(t.history.document.fileSize);
  const key=archiveFileKey(doc.tenantId,doc.schoolSlug,doc.id,doc.versions.length);
  await set(key,file);
  if(!stillSignedIn(ctx)) { await del(key); throw new Error(t.history.errors.denied); }
  return key;
}
export async function downloadArchiveFile(doc:ArchiveDocument, version:number, ctx:HistoryWriteContext) {
  if(!stillSignedIn(ctx) || !archiveVisible(doc,ctx)) throw new Error(t.history.errors.denied);
  const v=doc.versions.find(x=>x.number===version);
  if(!v || v.fileKey!==archiveFileKey(doc.tenantId,doc.schoolSlug,doc.id,version)) throw new Error(t.history.document.unavailable);
  const file=await get<Blob>(v.fileKey);
  if(!stillSignedIn(ctx)) throw new Error(t.history.errors.denied);
  if(!file) throw new Error(t.history.document.unavailable);
  const url=URL.createObjectURL(file); const a=document.createElement("a"); a.href=url;a.download=v.fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
