import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { usePlatform } from "@/stores/platform";
import { managerToUser } from "@/lib/rules/schools";
import { can, type Permission } from "@/lib/permissions";
import type { User } from "@/types/models";
import { useDepartmentWorkspace } from '@/context/department-workspace';

export function useCurrentUser(): User | undefined {
  const workspace = useDepartmentWorkspace();
  const userId = useAuth((s) => s.userId);
  const dbUser = useDb((s) => s.users.find((u) => u.id === userId));
  const mgr = usePlatform((s) => s.managers.find((m) => m.id === userId));
  return workspace?.actor ?? dbUser ?? (mgr ? managerToUser(mgr) : undefined);
}

export function useCan(perm: Permission): boolean {
  const user = useCurrentUser();
  return can(user?.role, perm);
}
