import { emptyRecord } from './phase3';
import type { DbData } from '@/stores/db';
import type { Phase3Record } from '@/types/phase3';
import { t } from '@/i18n';
/** Only absent Phase 3 datasets are initialized; existing data (including deliberately empty lists) stays intact. */
export function seedPhase3(data: Partial<DbData>, tenantId: string): void {
  if (Array.isArray(data.phase3Records)) return;
  const p=t.phase3.samples;
  const owner=(data.users??[]).find(u=>u.active);
  const base=(kind: Phase3Record['kind'], suffix: string, title: string): Phase3Record=>({...emptyRecord(kind,tenantId,`${tenantId}-p3-${suffix}`,owner),title,date:'2026-12-06',issueDate:'2026-11-28',location:p.location,ownerId:owner?.id??''});
  const songs=(data.mezmurs??[]).map(m=>({...base('song',m.id,m.title),id:`${tenantId}-${m.id}`,body:m.lyrics,category:m.category,authorName:m.author,status:m.published?'approved' as const:'draft' as const,url:m.audioUrl??m.videoUrl??''}));
  const programs=(data.artsPrograms??[]).map(a=>({...base('program',a.id,a.title),body:a.description,category:a.type==='poem'?'poetry':a.type==='mezmur'?'presentation':a.type,status:a.status==='done'?'completed' as const:a.status==='rehearsing'?'active' as const:'planned' as const,date:a.date}));
  const song=songs[0]??{...base('song','song',p.song),body:p.lyrics,category:p.season,status:'approved' as const};
  const program=programs[0]??{...base('program','program',p.program),category:'poetry'};
  const meeting={...base('meeting','meeting',p.meeting),actions:owner?[{id:`${tenantId}-action`,title:p.agenda,ownerId:owner.id,deadline:'2026-12-10',resolution:'',status:'planned' as const}]:[]};
  data.phase3Records=[...(songs.length?songs:[song]),...((data.practiceSchedules??[]).length?(data.practiceSchedules??[]).map(r=>({...base('practice',r.id,r.title),date:r.date,startTime:r.startTime,endTime:r.endTime,location:r.location,body:r.trainer,linkedId:r.mezmurIds[0]?`${tenantId}-${r.mezmurIds[0]}`:''})):[{...base('practice','practice',p.practice),linkedId:song.id}]),...(programs.length?programs:[program]),{...base('rehearsal','rehearsal',p.rehearsal),linkedId:program.id}, {...base('message','message',p.announcement),body:p.message,status:'published'},meeting,{...base('minutes','minutes',p.minutes),body:p.resolution,linkedId:meeting.id,actions:meeting.actions},{...base('document','document',p.document),body:p.message,category:'letter'}];
}
