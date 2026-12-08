import type { School } from "@/types/tenant";
import type { User } from "@/types/models";

/** Slugs that collide with platform or legacy root routes and can never be a school's URL. */
export const RESERVED_SLUGS = [
  "system-admin", "login", "api", "admin", "dashboard", "students", "attendance", "finance", "assets",
  "arts", "communication", "secretary", "classes", "events", "tasks", "notifications", "departments", "mezmur", "mezmur-library", "reports", "history", "profile", "settings",
];

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MIN = 3;
export const SLUG_MAX = 40;

export type SlugError = "required" | "format" | "length" | "reserved" | "taken" | null;

/** Turns any text into a URL slug; Amharic-only text yields "" (callers fall back to email/location). */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

export function validateSlug(slug: string, schools: School[], excludeId?: string): SlugError {
  const s = slug.trim();
  if (!s) return "required";
  if (!SLUG_PATTERN.test(s)) return "format";
  if (s.length < SLUG_MIN || s.length > SLUG_MAX) return "length";
  if (RESERVED_SLUGS.includes(s)) return "reserved";
  if (schools.some((x) => x.slug === s && x.id !== excludeId)) return "taken";
  return null;
}

/** Suggests a unique, valid slug from the school's name, email or location, adding -2, -3… on collision. */
export function suggestSlug(input: { schoolName?: string; email?: string; location?: string }, schools: School[]): string {
  const candidates = [input.schoolName ?? "", (input.email ?? "").split("@")[0] ?? "", input.location ?? ""];
  let base = candidates.map(slugify).find((c) => c.length >= SLUG_MIN) ?? "school";
  if (RESERVED_SLUGS.includes(base)) base = `${base}-school`;
  let slug = base;
  for (let n = 2; validateSlug(slug, schools) !== null; n++) slug = `${base}-${n}`;
  return slug;
}

export interface SchoolInput {
  schoolName: string;
  slug: string;
  location: string;
  phone: string;
  email: string;
}

export type SchoolErrors = Partial<Record<keyof SchoolInput, string>>;

const PHONE = /^\+?[0-9]{9,15}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns error codes per field; empty object means valid. */
export function validateSchool(input: SchoolInput, schools: School[], excludeId?: string): SchoolErrors {
  const e: SchoolErrors = {};
  if (!input.schoolName.trim()) e.schoolName = "required";
  if (!input.location.trim()) e.location = "required";
  const slugErr = validateSlug(input.slug, schools, excludeId);
  if (slugErr) e.slug = slugErr;
  if (!input.phone.trim()) e.phone = "required";
  else if (!PHONE.test(input.phone.replace(/\s/g, ""))) e.phone = "format";
  if (input.email.trim() && !EMAIL.test(input.email.trim())) e.email = "format";
  return e;
}

export interface ManagerInput {
  fullName: string;
  username: string;
  phone: string;
}

export interface ManagerAccount extends ManagerInput {
  id: string;
  schoolId: string;
  /** Always the School Manager role — the platform never creates other school roles. */
  role: "manager";
  /** Temporary or updated password for local/mock auth before live Sanctum wiring. */
  password?: string;
  mustChangePassword: boolean;
  createdAt: string;
}

export function managerToUser(m: ManagerAccount): User {
  return {
    id: m.id,
    username: m.username,
    fullName: m.fullName,
    email: "",
    phone: m.phone,
    role: "manager",
    active: true,
    failedLogins: 0,
    mustChangePassword: m.mustChangePassword,
    tenantId: m.schoolId,
    createdAt: m.createdAt,
  };
}

export type PasswordChangeError = "required" | "length" | "mismatch" | null;

export function validatePasswordChange(next: string, confirm: string): PasswordChangeError {
  if (!next || !confirm) return "required";
  if (next.length < 6) return "length";
  if (next !== confirm) return "mismatch";
  return null;
}

export function validateManager(input: ManagerInput, managers: ManagerAccount[], excludeId?: string): Partial<Record<keyof ManagerInput, string>> {
  const e: Partial<Record<keyof ManagerInput, string>> = {};
  if (!input.fullName.trim()) e.fullName = "required";
  const u = input.username.trim().toLowerCase();
  if (!u) e.username = "required";
  else if (!/^[a-z0-9._]{3,30}$/.test(u)) e.username = "format";
  else if (managers.some((m) => m.username.toLowerCase() === u && m.id !== excludeId)) e.username = "taken";
  if (input.phone.trim() && !PHONE.test(input.phone.replace(/\s/g, ""))) e.phone = "format";
  return e;
}

/** Demo platform admin credentials used by the local mock adapter until the real API is wired. */
export const PLATFORM_DEMO_USERNAME = "sysadmin";
export const PLATFORM_DEMO_PASSWORD = "Platform@2026";

export function checkPlatformCredentials(username: string, password: string): boolean {
  return username.trim().toLowerCase() === PLATFORM_DEMO_USERNAME && password === PLATFORM_DEMO_PASSWORD;
}
