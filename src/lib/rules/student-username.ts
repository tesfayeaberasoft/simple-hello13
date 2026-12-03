/** Student login usernames (የመግቢያ ስም): unique within one school's dataset only. */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(v: string): string {
  return v.trim().toLowerCase();
}

export function isValidUsername(v: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(v));
}

/** Default username from a student code like "ቅሚ-007" → "stu007". */
export function baseStudentUsername(code: string): string {
  const digits = code.replace(/\D/g, "");
  return `stu${digits || "0"}`;
}

/** First free username starting from `desired`, adding -2, -3… on clashes (case-insensitive). */
export function uniqueUsername(desired: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map(normalizeUsername));
  const base = normalizeUsername(desired);
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** The username shown for a student: saved value, else the linked account's, else the code-based default. */
export function studentUsername(
  st: { id: string; code: string; username?: string | undefined },
  users: ReadonlyArray<{ studentId?: string | undefined; username: string }>,
): string {
  return st.username || users.find((u) => u.studentId === st.id)?.username || baseStudentUsername(st.code);
}

/** All usernames in use in this school, optionally ignoring one student (when editing). */
export function takenUsernames(
  students: ReadonlyArray<{ id: string; code: string; username?: string | undefined }>,
  users: ReadonlyArray<{ studentId?: string | undefined; username: string }>,
  exceptStudentId?: string,
): string[] {
  return [
    ...users.filter((u) => !exceptStudentId || u.studentId !== exceptStudentId).map((u) => u.username),
    ...students.filter((s) => s.id !== exceptStudentId).map((s) => studentUsername(s, users)),
  ];
}
