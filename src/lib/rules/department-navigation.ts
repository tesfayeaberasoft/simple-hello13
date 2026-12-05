/** An absent tab is the department dashboard, never the projects view. */
export function developmentView(tab: unknown): 'dashboard' | 'projects' {
  return tab === 'projects' ? 'projects' : 'dashboard';
}

/** Shared by desktop, phone navigation and the More sheet. */
export function departmentNavActive(itemTab: string | undefined, tab: unknown, itemDepartment?: string, department?: unknown): boolean {
  if (itemDepartment && typeof department === 'string' && itemDepartment !== department) return false;
  return (itemTab ?? '') === (typeof tab === 'string' ? tab : '');
}