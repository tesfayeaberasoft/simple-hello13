/** Pure tenant data-scoping rules: each school's records live under their own storage key. */
export const LEGACY_DB_KEY = "ssms-db-v1";

/** Legacy school registered as a full multi-tenant school. */
export const DEFAULT_TENANT_ID = "school-baja";
export const DEFAULT_TENANT_SLUG = "baja";
export const DEFAULT_SCHOOL_NAME = "ባጃ ቅዱስ ሚካኤል ሰንበት ትምህርት ቤት";

/** Only Baja owns the pre-seeded legacy sample dataset and sample users; other schools start clean. */
export const DEMO_TENANT_SLUGS: readonly string[] = [DEFAULT_TENANT_SLUG];

export function tenantDbKey(slug: string | null | undefined): string {
  return slug ? `${LEGACY_DB_KEY}:${slug}` : LEGACY_DB_KEY;
}

export function isDemoTenant(slug: string | null | undefined): boolean {
  return !!slug && DEMO_TENANT_SLUGS.includes(slug);
}

export interface Branding {
  name: string;
  location: string;
}

/** Header/branding for the active school; the legacy name is used only outside any /:schoolSlug tenant. */
export function tenantBranding(
  school: { schoolName: string; location: string } | null | undefined,
  legacyName: string,
): Branding {
  return school ? { name: school.schoolName, location: school.location } : { name: legacyName, location: "" };
}
