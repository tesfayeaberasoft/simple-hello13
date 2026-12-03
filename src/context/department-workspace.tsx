import { createContext, useContext } from 'react';
import type { DepartmentKey } from '@/lib/rules/leadership-assignments';
import type { User } from '@/types/models';

export const DepartmentWorkspaceContext = createContext<{
  actor: User; departmentId: string; departmentKey: DepartmentKey;
} | null>(null);
export const useDepartmentWorkspace = () => useContext(DepartmentWorkspaceContext);