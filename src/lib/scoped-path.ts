/** Prefix a legacy root path ("/dashboard") with the active school slug when inside `/:schoolSlug/...`. */
export function scopePath(slug: string | undefined, to: string): string {
  if (!slug) return to;
  const prefix = `/${slug}`;
  if (to === prefix || to.startsWith(`${prefix}/`)) return to;
  return to === "/" ? prefix : `${prefix}${to}`;
}
