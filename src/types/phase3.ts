export type Phase3Module = 'mezmur' | 'arts' | 'communication' | 'secretary';
export type Phase3Kind = 'song' | 'practice' | 'media' | 'program' | 'rehearsal' | 'message' | 'meeting' | 'minutes' | 'document' | 'card';
export type Phase3Status = 'draft' | 'planned' | 'active' | 'completed' | 'approved' | 'published' | 'scheduled';
export type Audience = 'all' | 'students' | 'teachers' | 'division' | 'class' | 'responsibility' | 'department' | 'user';
export interface MeetingAction { id: string; title: string; ownerId: string; deadline: string; resolution: string; status: 'planned' | 'completed'; }
export interface DocumentVersion { version: number; body: string; url: string; attachmentKey: string; createdAt: string; authorId: string; }
/** Explicit shared fields permit a schema-driven editor while kind-specific rules validate each record. */
export interface Phase3Record {
  id: string; tenant_id: string; kind: Phase3Kind; title: string; body: string; category: string;
  date: string; startTime: string; endTime: string; location: string; ownerId: string; participantIds: string[];
  linkedId: string; status: Phase3Status; progress: number; url: string; attachmentKey: string;
  confidential: boolean; version: number; versions: DocumentVersion[]; memberId: string; issueDate: string;
  targetType: Audience; targetIds: string[]; readBy: string[]; authorId: string; authorName: string;
  createdAt: string; updatedAt: string; actions: MeetingAction[];
}
export interface Phase3Mutation { record: Phase3Record; }
