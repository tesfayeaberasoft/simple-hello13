import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useAuth } from '@/stores/auth';
import { useDb } from '@/stores/db';
import { studentTeachingActor, teachingPageAllowed } from '@/lib/rules/teacher-registration';
import type { User } from '@/types/models';

const TeachingWorkspaceContext = createContext<{ actor: User; student: User } | null>(null);
export const useTeachingWorkspace = () => useContext(TeachingWorkspaceContext);

/** URL-scoped presentation, revalidated against the live assignment on every render. */
export function TeachingWorkspaceBoundary({ slug, children }: { slug: string; children: ReactNode }) {
  const navigate = useNavigate();
  const mode = useRouterState({ select: s => {
    const value = (s.location.search as Record<string, unknown>)['mode'];
    return typeof value === 'string' ? value : undefined;
  } });
  const pathname = useRouterState({ select: s => s.location.pathname });
  const userId = useAuth(s => s.userId);
  const sessionSlug = useAuth(s => s.tenantSlug);
  const student = useDb(s => s.users.find(u => u.id === userId));
  const teachers = useDb(s => s.teachers);
  const tenantId = useDb(s => s.tenantId);
  const dataSlug = useDb(s => s.tenantSlug);
  const requested = mode === 'teacher' && student?.role === 'student';
  const actor = requested && slug === sessionSlug && slug === dataSlug && teachingPageAllowed(pathname)
    ? studentTeachingActor(student, teachers, tenantId, slug) : undefined;
  useEffect(() => {
    if (requested && !actor) void navigate({ to: '/$schoolSlug/dashboard', params: { schoolSlug: slug }, search: {}, replace: true });
  }, [requested, actor, navigate, slug]);
  if (requested && (!actor || !student)) return null;
  return <TeachingWorkspaceContext.Provider value={actor && student ? { actor, student } : null}>{children}</TeachingWorkspaceContext.Provider>;
}