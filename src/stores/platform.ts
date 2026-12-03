import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ManagerAccount, ManagerInput } from "@/lib/rules/schools";
import { generateTempPassword } from "@/lib/rules/accounts";
import { useTenant } from "@/stores/tenant";
import { syncManagerCredential } from "@/lib/rules/login";
import type { User } from "@/types/models";

interface PlatformState {
  /** Platform admin session — separate from any school session. */
  adminToken: string | null;
  managers: ManagerAccount[];
  signIn: (token: string) => void;
  signOut: () => void;
  /** Creates (or replaces) the School Manager for a school and links it on the school record. */
  assignManager: (schoolId: string, input: ManagerInput) => ManagerAccount;
  /** Updates an assigned School Manager's password and clears the mustChangePassword flag. */
  changeManagerPassword: (managerId: string, newPassword: string) => void;
  /** Mirrors a school-side manager user's password onto the platform manager account. */
  syncFromUser: (user: User) => void;
}

export const usePlatform = create<PlatformState>()(
  persist(
    (set, get) => ({
      adminToken: null,
      managers: [],
      signIn: (token) => set({ adminToken: token }),
      signOut: () => set({ adminToken: null }),
      assignManager: (schoolId, input) => {
        const existing = get().managers.find((m) => m.schoolId === schoolId);
        const tempPassword = generateTempPassword();
        const account: ManagerAccount = {
          id: existing?.id ?? `mgr-${Math.random().toString(36).slice(2, 10)}`,
          schoolId,
          fullName: input.fullName.trim(),
          username: input.username.trim().toLowerCase(),
          phone: input.phone.trim(),
          role: "manager",
          password: tempPassword,
          mustChangePassword: true,
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        set((s) => ({ managers: [...s.managers.filter((m) => m.schoolId !== schoolId), account] }));
        useTenant.getState().updateSchool(schoolId, { managerUserId: account.id });
        return account;
      },
      changeManagerPassword: (managerId, newPassword) =>
        set((s) => ({
          managers: s.managers.map((m) =>
            m.id === managerId ? { ...m, password: newPassword.trim(), mustChangePassword: false } : m,
          ),
        })),
      syncFromUser: (user) => set((s) => ({ managers: syncManagerCredential(s.managers, user) })),
    }),
    { name: "ssms-platform", storage: createJSONStorage(() => localStorage) },
  ),
);
