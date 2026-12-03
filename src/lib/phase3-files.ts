import { get, set } from 'idb-keyval';
import { t } from '@/i18n';
export const MAX_DOCUMENT_BYTES=10*1024*1024;
export function documentFileAllowed(file: Pick<File,'size'|'type'>): boolean {
  return file.size<=MAX_DOCUMENT_BYTES && (['application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type)||file.type.startsWith('image/')||file.type.startsWith('audio/')||file.type.startsWith('video/'));
}
export async function saveDepartmentFile(tenantId:string,id:string,file:File):Promise<string> {
  if(!documentFileAllowed(file)) throw new Error(t.phase3.fileLimit);
  const key=`ssms-file:${encodeURIComponent(tenantId)}:${id}:${crypto.randomUUID()}`;
  await set(key,file); return key;
}
export async function openDepartmentFile(tenantId:string,key:string):Promise<void> {
  if(!key.startsWith(`ssms-file:${encodeURIComponent(tenantId)}:`)) throw new Error(t.toast.noPermission);
  const file=await get<Blob>(key); if(!file)throw new Error(t.phase3.fileError);
  const url=URL.createObjectURL(file); const a=document.createElement('a'); a.href=url;a.download=file instanceof File?file.name:t.phase3.documents;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
