/** Clears session-scoped state on sign-out or school switch so data never crosses tenants/users. */
import { useAuth } from "@/stores/auth";
import { useTenant } from "@/stores/tenant";
import { useSyncQueue } from "@/lib/sync-queue";

export function resetTenantSession(): void {
  useSyncQueue.getState().reset();
  useAuth.getState().clear();
  useTenant.getState().clearActive();
}
