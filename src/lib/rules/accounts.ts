import { ORGANIZATIONAL_ROLES, isSchoolManager } from "./roles";
import type { Role, User } from "@/types/models";

/** Roles the Chairperson can assign under Administration → Users (students are managed on Students, teachers by Education Head). */
export const STAFF_ROLES: Role[] = ORGANIZATIONAL_ROLES.filter(r => r !== "student" && r !== "system_admin" && r !== "teacher");

export function staffUsers(users: User[]): User[] {
  return users.filter((u) => u.role !== "student" && u.role !== "system_admin");
}

/** No look-alike characters (0/O, 1/l/I) so a password read aloud or copied by hand stays correct. */
export const TEMP_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
export const TEMP_PASSWORD_LENGTH = 10;

function secureRandomInt(max: number): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return (buf[0] ?? 0) % max;
}

/** One-time temporary password (FR-102). */
export function generateTempPassword(random: (max: number) => number = secureRandomInt): string {
  let out = "";
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) out += TEMP_PASSWORD_ALPHABET[random(TEMP_PASSWORD_ALPHABET.length)];
  return out;
}

export type AccountBlock = "self" | "last_manager" | null;

/** Why an account may not be suspended: your own account, or the last active School Manager. Reactivating is never blocked. */
export function suspendBlock(users: User[], targetId: string, currentUserId?: string): AccountBlock {
  const target = users.find((u) => u.id === targetId);
  if (!target || !target.active) return null;
  if (target.id === currentUserId) return "self";
  if (isSchoolManager(target.role) && users.filter((u) => isSchoolManager(u.role) && u.active).length <= 1) return "last_manager";
  return null;
}

/** Why a role change is refused: changing your own role, or moving the last active School Manager to another role. */
export function roleChangeBlock(users: User[], targetId: string, nextRole: Role, currentUserId?: string): AccountBlock {
  const target = users.find((u) => u.id === targetId);
  if (!target || target.role === nextRole) return null;
  if (target.id === currentUserId) return "self";
  if (isSchoolManager(target.role) && target.active && users.filter((u) => isSchoolManager(u.role) && u.active).length <= 1) return "last_manager";
  return null;
}

export type CredentialError = "username_invalid" | "username_taken" | "password_short";
export const MIN_PASSWORD_LENGTH = 4;

/** Chairperson sets a staff login: username must be valid and unique in the school, password at least 4 characters (blank keeps the current one unless still pending). */
export function credentialError(users: User[], id: string, username: string, password: string): CredentialError | null {
  const name = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(name)) return "username_invalid";
  if (users.some((u) => u.id !== id && u.username.trim().toLowerCase() === name)) return "username_taken";
  const target = users.find((u) => u.id === id);
  const pw = password.trim();
  if ((pw || target?.credentialsPending || !target) && pw.length < MIN_PASSWORD_LENGTH) return "password_short";
  return null;
}
