import { RESERVED_SLUGS } from "./schools";
import { DEFAULT_TENANT_SLUG } from "./tenant-data";

const NON_TENANT_SEGMENTS = new Set([...RESERVED_SLUGS, "announcements", "development", "department"]);

export type SchoolHome = "/$schoolSlug/mezmur" | "/$schoolSlug/arts" | "/$schoolSlug/communication" | "/$schoolSlug/secretary" | "/$schoolSlug/dashboard" | "/$schoolSlug/membership" | "/$schoolSlug/education";
/** Department heads land on their own department page after sign-in; everyone else on the dashboard. */
export function homeRouteForRole(role: string | undefined): SchoolHome {
  if (role === "mezmur_head" || role === "mezmur") return "/$schoolSlug/mezmur";
  if (role === "arts_head") return "/$schoolSlug/arts";
  if (role === "communication_head") return "/$schoolSlug/communication";
  if (role === "secretary") return "/$schoolSlug/secretary";
  if (role === "membership_head") return "/$schoolSlug/membership";
  if (role === "education_head") return "/$schoolSlug/education";
  return "/$schoolSlug/dashboard";
}

/** Concrete post-sign-in URL for a role in one school (or the legacy root dashboard). */
export function homePathForRole(role: string | undefined, schoolSlug: string | undefined): string {
  if (!schoolSlug) return "/dashboard";
  return homeRouteForRole(role).replace("$schoolSlug", schoolSlug);
}

/** A school session must have both credentials and belong to the requested school. */
export function schoolEntryRoute(
  schoolSlug: string,
  session: { userId: string | null; token: string | null; tenantSlug: string | null },
): "/$schoolSlug/dashboard" | "/$schoolSlug/login" {
  return session.userId && session.token && session.tenantSlug === schoolSlug
    ? "/$schoolSlug/dashboard"
    : "/$schoolSlug/login";
}

/**
 * Resolves a legacy non-slugged route (e.g. `/dashboard` or `/students`) to a tenant-scoped URL.
 * Signed-out visitors go to `/baja/login`; legacy sessions (`tenantSlug === null`) upgrade to `baja`.
 */
export function legacyAuthedRedirectPath(
  pathname: string,
  session: { userId: string | null; token: string | null; tenantSlug: string | null },
  hasSchool: (slug: string) => boolean,
): { path: string; resolvedSlug: string; promoteSession: boolean } {
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const existingSlug = schoolSlugFromPathname(cleanPath);
  if (existingSlug) {
    return { path: cleanPath, resolvedSlug: existingSlug, promoteSession: false };
  }
  if (!session.userId || !session.token) {
    return { path: `/${DEFAULT_TENANT_SLUG}/login`, resolvedSlug: DEFAULT_TENANT_SLUG, promoteSession: false };
  }
  const slug =
    session.tenantSlug && hasSchool(session.tenantSlug)
      ? session.tenantSlug
      : DEFAULT_TENANT_SLUG;
  return {
    path: `/${slug}${cleanPath === "/" ? "/dashboard" : cleanPath}`,
    resolvedSlug: slug,
    promoteSession: session.tenantSlug !== slug,
  };
}

const LEGACY_STATIC_SUBPATHS = {
  "/arts": "/$schoolSlug/arts",
  "/communication": "/$schoolSlug/communication",
  "/secretary": "/$schoolSlug/secretary",
  "/admin": "/$schoolSlug/admin",
  "/announcements": "/$schoolSlug/announcements",
  "/assets": "/$schoolSlug/assets",
  "/attendance": "/$schoolSlug/attendance",
  "/classes": "/$schoolSlug/classes",
  "/dashboard": "/$schoolSlug/dashboard",
  "/department": "/$schoolSlug/department",
  "/departments": "/$schoolSlug/departments",
  "/development": "/$schoolSlug/development",
  "/education": "/$schoolSlug/education",
  "/events": "/$schoolSlug/events",
  "/finance": "/$schoolSlug/finance",
  "/membership": "/$schoolSlug/membership",
  "/mezmur": "/$schoolSlug/mezmur",
  "/mezmur-library": "/$schoolSlug/mezmur-library",
  "/notifications": "/$schoolSlug/notifications",
  "/profile": "/$schoolSlug/profile",
  "/reports": "/$schoolSlug/reports",
  "/history": "/$schoolSlug/history",
  "/history/students": "/$schoolSlug/history/students",
  "/history/education": "/$schoolSlug/history/education",
  "/history/leadership": "/$schoolSlug/history/leadership",
  "/history/departments": "/$schoolSlug/history/departments",
  "/history/finance": "/$schoolSlug/history/finance",
  "/history/attendance": "/$schoolSlug/history/attendance",
  "/history/assets": "/$schoolSlug/history/assets",
  "/history/documents": "/$schoolSlug/history/documents",
  "/history/closing": "/$schoolSlug/history/closing",
  "/history/audit": "/$schoolSlug/history/audit",
  "/history/timeline": "/$schoolSlug/history/timeline",
  "/history/report": "/$schoolSlug/history/report",
  "/students": "/$schoolSlug/students",
  "/tasks": "/$schoolSlug/tasks",
} as const;

type LegacyStaticTarget = (typeof LEGACY_STATIC_SUBPATHS)[keyof typeof LEGACY_STATIC_SUBPATHS];

export type LegacyAuthedRedirectTarget =
  | { to: "/$schoolSlug/login"; params: { schoolSlug: string } }
  | { to: LegacyStaticTarget; params: { schoolSlug: string } }
  | { to: "/$schoolSlug/students/$id"; params: { schoolSlug: string; id: string } };

/** Typed TanStack Router target for redirecting legacy `/_authenticated/*` routes to `/$schoolSlug/*`. */
export function legacyAuthedRedirectTarget(
  pathname: string,
  session: { userId: string | null; token: string | null; tenantSlug: string | null },
  hasSchool: (slug: string) => boolean,
): { target: LegacyAuthedRedirectTarget; resolvedSlug: string; promoteSession: boolean } {
  const res = legacyAuthedRedirectPath(pathname, session, hasSchool);
  const schoolSlug = res.resolvedSlug;
  if (!session.userId || !session.token) {
    return {
      target: { to: "/$schoolSlug/login", params: { schoolSlug: DEFAULT_TENANT_SLUG } },
      resolvedSlug: DEFAULT_TENANT_SLUG,
      promoteSession: false,
    };
  }
  const trimmed = pathname.replace(/\/+$/, "") || "/dashboard";
  const studentMatch = /^\/students\/([^/]+)$/.exec(trimmed);
  if (studentMatch?.[1]) {
    return {
      target: { to: "/$schoolSlug/students/$id", params: { schoolSlug, id: decodeURIComponent(studentMatch[1]) } },
      resolvedSlug: schoolSlug,
      promoteSession: res.promoteSession,
    };
  }
  const mapped = (LEGACY_STATIC_SUBPATHS as Record<string, LegacyStaticTarget | undefined>)[trimmed];
  return {
    target: { to: mapped ?? "/$schoolSlug/dashboard", params: { schoolSlug } },
    resolvedSlug: schoolSlug,
    promoteSession: res.promoteSession,
  };
}

export interface LogoutRedirectInput {
  pathname?: string | null | undefined;
  routeSlug?: string | null | undefined;
  tenantSlug?: string | null | undefined;
  activeSlug?: string | null | undefined;
}

/** Extracts the school slug from a pathname like "/woliso/dashboard", or null for platform/legacy routes. */
export function schoolSlugFromPathname(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const first = pathname.replace(/^\/+/, "").split("/")[0]?.trim() ?? "";
  if (!first || NON_TENANT_SEGMENTS.has(first)) return null;
  return first;
}

/**
 * Resolves the post-logout / 401 redirect path:
 * - `/system-admin/...` -> `/system-admin/login`
 * - School-scoped route (`/:schoolSlug/...`) or active `schoolSlug` -> `/${schoolSlug}/login`
 * - Legacy non-slugged route without a `schoolSlug` -> `/`
 */
export function logoutRedirectPath(input: LogoutRedirectInput): string {
  const path = input.pathname ?? "";
  if (path === "/system-admin" || path.startsWith("/system-admin/")) {
    return "/system-admin/login";
  }
  const slug =
    input.routeSlug?.trim() ||
    schoolSlugFromPathname(path) ||
    input.tenantSlug?.trim() ||
    input.activeSlug?.trim() ||
    null;
  if (slug && !NON_TENANT_SEGMENTS.has(slug)) {
    return `/${slug}/login`;
  }
  return "/";
}

export type LogoutRedirectTarget =
  | { to: "/system-admin/login" }
  | { to: "/$schoolSlug/login"; params: { schoolSlug: string } }
  | { to: "/" };

/** Typed TanStack Router navigation target matching `logoutRedirectPath`. */
export function logoutRedirectTarget(input: LogoutRedirectInput): LogoutRedirectTarget {
  const path = logoutRedirectPath(input);
  if (path === "/system-admin/login") return { to: "/system-admin/login" };
  if (path === "/") return { to: "/" };
  return { to: "/$schoolSlug/login", params: { schoolSlug: path.slice(1, -"/login".length) } };
}
/**
 * Smart `/` redirect: a valid signed-in school session goes to its dashboard;
 * otherwise the last visited existing school's login, falling back to `baja`.
 */
export function rootRedirectTarget(
  session: { userId: string | null; token: string | null; tenantSlug: string | null },
  lastVisitedSlug: string | null | undefined,
  hasSchool: (slug: string) => boolean,
): { to: "/$schoolSlug/dashboard" | "/$schoolSlug/login"; params: { schoolSlug: string } } {
  const valid = (s: string | null | undefined): s is string =>
    !!s && !NON_TENANT_SEGMENTS.has(s) && hasSchool(s);
  if (session.userId && session.token && valid(session.tenantSlug)) {
    return { to: "/$schoolSlug/dashboard", params: { schoolSlug: session.tenantSlug } };
  }
  const slug = valid(lastVisitedSlug) ? lastVisitedSlug : DEFAULT_TENANT_SLUG;
  return { to: "/$schoolSlug/login", params: { schoolSlug: slug } };
}
