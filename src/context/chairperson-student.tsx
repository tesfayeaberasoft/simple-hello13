import { createContext, useContext, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useDb } from '@/stores/db';
import { useAuth } from '@/stores/auth';
import { chairpersonStudentActor } from '@/lib/rules/chairperson-student';
import type { User } from '@/types/models';
const Context = createContext<{ actor: User; chairperson: User } | null>(null);
export const useChairpersonStudent = () => useContext(Context);
export function ChairpersonStudentBoundary({ slug, children }: { slug: string; children: ReactNode }) {
  const mode = useRouterState({ select: s => { const value = (s.location.search as Record<string, unknown>)['mode']; return typeof value === 'string' ? value : undefined; } });
  const userId = useAuth(s => s.userId), sessionSlug = useAuth(s => s.tenantSlug);
  const db = useDb();
  const chairperson = db.users.find(row => row.id === userId);
  const actor = mode === 'student' && db.tenantId && db.tenantSlug === slug
    ? chairpersonStudentActor(chairperson, db.students, { id: db.tenantId, slug }, sessionSlug) : undefined;
  return <Context.Provider value={actor && chairperson ? { actor, chairperson } : null}>{children}</Context.Provider>;
}
