/** An absent tab is the department dashboard, never the projects view. */
export function developmentView(tab: unknown): 'dashboard' | 'projects' {
  return tab === 'projects' ? 'projects' : 'dashboard';
}

/** Shared by desktop, phone navigation and the More sheet. */
export function financeDepartmentView(tab: unknown): 'dashboard' | 'finance' | 'tasks' | 'reports' {
  if (tab === 'department-tasks') return 'tasks';
  if (tab === 'department-report') return 'reports';
  if (typeof tab === 'string' && ['finance-overview', 'ledger', 'transfers', 'contributions', 'reconciliation', 'review'].includes(tab)) return 'finance';
  return 'dashboard';
}

/** Asset operations stay inside one destination while retaining their existing internal tabs. */
export function assetDepartmentView(tab: unknown): 'dashboard' | 'assets' | 'tasks' | 'reports' {
  if (tab === 'department-tasks') return 'tasks';
  if (tab === 'department-report') return 'reports';
  if (typeof tab === 'string' && ['assets-overview', 'inventory', 'categories', 'issues', 'maintenance', 'allocations', 'history'].includes(tab)) return 'assets';
  return 'dashboard';
}

export function departmentNavActive(itemTab: string | undefined, tab: unknown, itemDepartment?: string, department?: unknown): boolean {
  if (typeof department === 'string' && itemDepartment !== department) return false;
  if (itemTab === 'dashboard') return tab === undefined || tab === 'dashboard' || tab === 'overview';
  if (itemTab === 'finance-overview') return financeDepartmentView(tab) === 'finance';
  if (itemTab === 'assets-overview') return assetDepartmentView(tab) === 'assets';
  return (itemTab ?? '') === (typeof tab === 'string' ? tab : '');
}