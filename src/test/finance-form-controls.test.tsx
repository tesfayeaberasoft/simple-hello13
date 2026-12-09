import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FinancePage } from '@/components/finance/FinancePage';
import { AssetsPage } from '@/components/assets/AssetsPage';
import { ReportsPage } from '@/components/reports/ReportsPage';
import { TenantProvider } from '@/context/tenant';
import { useAuth } from '@/stores/auth';
import { useDb } from '@/stores/db';
import { useTenant } from '@/stores/tenant';
import { finance as f } from '@/i18n/am/finance';
import { t } from '@/i18n';
import type { User } from '@/types/models';
import * as seed from '@/data/mock';

const router = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => router.navigate,
  useRouterState: () => router.search,
}));
vi.mock('@/hooks/use-scoped-path', () => ({ useScopedPath: () => (path: string) => path }));
vi.mock('@/components/reports/DepartmentReportAction', () => ({ DepartmentReportAction: () => null }));
vi.mock('recharts', () => {
  const Empty = () => null;
  return { Area: Empty, AreaChart: Empty, CartesianGrid: Empty, Legend: Empty, ResponsiveContainer: Empty, Tooltip: Empty, XAxis: Empty, YAxis: Empty };
});

const spreadsheetActions = ['ወደ ሰንጠረዥ ላክ', 'ወደ ሰንጠረዡ ላክ'];
let school: NonNullable<ReturnType<ReturnType<typeof useTenant.getState>['getSchool']>>;

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  router.search = {};
  router.navigate.mockReset();
  const tenant = useTenant.getState().getSchool('baja');
  if (!tenant) throw new Error('Missing Baja fixture');
  school = tenant;
  useDb.getState().activateTenant(school);
  const financeUser = seed.users.find(user => user.role === 'finance');
  if (!financeUser) throw new Error('Missing finance fixture');
  const actor: User = { ...financeUser, tenantId: school.id, schoolSlug: school.slug, active: true };
  useDb.setState({ users: [actor] });
  useAuth.getState().setSession(actor.id, 'finance-form-test', school.slug);
});

afterEach(() => {
  cleanup();
  useAuth.getState().clear();
});

describe('finance entry fields', () => {
  it('removes event and development-project links from income but keeps both on expense', () => {
    render(<FinancePage />);
    fireEvent.click(screen.getAllByRole('button', { name: f.income })[0]!);
    let dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText(f.event)).toBeNull();
    expect(dialog.queryByLabelText(f.project)).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: f.cancel }));

    fireEvent.click(screen.getByRole('button', { name: f.expense }));
    dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText(f.event)).toBeInTheDocument();
    expect(dialog.getByLabelText(f.project)).toBeInTheDocument();
  });
});

describe('spreadsheet action removal', () => {
  it.each(['overview', 'ledger', 'contributions', 'reconciliation'])('has no spreadsheet-send action on Finance %s', tab => {
    router.search = { tab };
    render(<FinancePage />);
    for (const label of spreadsheetActions) expect(screen.queryByRole('button', { name: label })).toBeNull();
  });

  it('has no spreadsheet-send action on Assets', () => {
    const assetUser = seed.users.find(user => user.role === 'asset');
    if (!assetUser) throw new Error('Missing asset fixture');
    const actor: User = { ...assetUser, tenantId: school.id, schoolSlug: school.slug, active: true };
    useDb.setState({ users: [actor] });
    useAuth.getState().setSession(actor.id, 'asset-form-test', school.slug);
    render(<AssetsPage />);
    for (const label of spreadsheetActions) expect(screen.queryByRole('button', { name: label })).toBeNull();
  });

  it('keeps PDF and Excel as the report export actions', () => {
    render(<TenantProvider slug={school.slug} school={school}><ReportsPage /></TenantProvider>);
    expect(screen.getByRole('button', { name: t.reports.pdf })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.reports.excel })).toBeInTheDocument();
    for (const label of spreadsheetActions) expect(screen.queryByRole('button', { name: label })).toBeNull();
  });
});
