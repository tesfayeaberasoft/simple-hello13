import 'fake-indexeddb/auto';
import { clear, get } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/services/api';
import { currentScope, submitOrQueue, useSyncQueue } from '@/lib/sync-queue';
import { itemsForScope, queueKey, stampItem } from '@/lib/rules/tenant-isolation';
import { useAuth } from '@/stores/auth';
import { useUi } from '@/stores/ui';
import { useDb, tenantSeedData } from '@/stores/db';
import { useTenant } from '@/stores/tenant';
import type { SyncItem } from '@/types/models';

beforeEach(async () => {
  useSyncQueue.getState().reset();
  await clear();
  const school = useTenant.getState().getSchool('bontu');
  if (!school) throw new Error('Missing test school');
  useDb.getState().activateTenant(school);
  useDb.setState({ ...tenantSeedData(school), users: [{ id: 'race-user', username: 'race', fullName: 'ሰብሳቢ', email: '', phone: '', role: 'school_manager', active: true, failedLogins: 0, createdAt: '2026-01-01', tenantId: school.id, schoolSlug: school.slug }], tasks: ['task-1', 'reload-task'].map(id => ({ id, title: id, description: '', assigneeName: 'ሰብሳቢ', assigneeUserId: 'race-user', dueDate: '2026-12-20', status: 'Pending', priority: 'normal', createdAt: '2026-01-01', tenant_id: school.id, schoolSlug: school.slug })) });
  useAuth.getState().setSession('race-user', 'test-token', 'bontu');
  useUi.setState({ simulateOffline: false });
});
afterEach(() => { vi.restoreAllMocks(); useSyncQueue.getState().reset(); useAuth.getState().clear(); });

describe('scoped offline replay finalization', () => {
  it('keeps the original idempotency key when an accepted request loses its response', async () => {
    const send = vi.spyOn(api.tasks, 'updateStatus')
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'network' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: null });
    expect(await submitOrQueue({ kind: 'task_update', data: { id: 'task-1', status: 'Completed' } }, 'task')).toEqual({ ok: true, queued: true });
    const originalKey = send.mock.calls[0]?.[2];
    expect(originalKey).toBeTruthy();
    expect(useSyncQueue.getState().items[0]?.clientUuid).toBe(originalKey);
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 1, failed: 0 });
    expect(send.mock.calls[1]?.[2]).toBe(originalKey);
  });

  it('stops the old replay batch on school switch without updating the new queue', async () => {
    await useSyncQueue.getState().enqueue({ kind: 'task_update', data: { id: 'old-1', status: 'Completed' } }, 'old');
    await useSyncQueue.getState().enqueue({ kind: 'task_update', data: { id: 'old-2', status: 'Completed' } }, 'old');
    let finish: (() => void) | undefined;
    const send = vi.spyOn(api.tasks, 'updateStatus').mockImplementation(() => new Promise(resolve => {
      finish = () => resolve({ ok: true, status: 200, data: null });
    }));
    const replay = useSyncQueue.getState().syncNow();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    useSyncQueue.getState().reset();
    useAuth.getState().setSession('other-user', 'other-token', 'woliso');
    const other = await useSyncQueue.getState().enqueue({ kind: 'task_update', data: { id: 'new-1', status: 'Pending' } }, 'new');
    if (!finish) throw new Error('Replay did not start');
    finish();
    await replay;
    expect(send).toHaveBeenCalledTimes(1);
    expect(useSyncQueue.getState().items).toEqual([other]);
    expect(useSyncQueue.getState().syncing).toBe(false);
  });

  it('persists tenant/user metadata and recovers pending writes after a reload', async () => {
    useUi.setState({ simulateOffline: true });
    await submitOrQueue({ kind: 'task_update', data: { id: 'reload-task', status: 'Completed' } }, 'task');
    const scope = currentScope();
    const stored = await get<SyncItem[]>(queueKey(scope));
    expect(stored?.[0]).toMatchObject({ tenant_id: 'school-bontu', school_slug: 'bontu', user_id: 'race-user', status: 'pending' });
    useSyncQueue.getState().reset();
    await useSyncQueue.getState().load();
    expect(useSyncQueue.getState().items).toEqual(stored);
  });

  it('rejects a queue row with a mismatched school slug even when tenant and user IDs match', () => {
    const scope = currentScope();
    const row = stampItem({ clientUuid: 'foreign', kind: 'task_update', label: '', payload: {}, createdAt: '', status: 'pending' }, { ...scope, schoolSlug: 'woliso' });
    expect(itemsForScope([row], scope)).toEqual([]);
  });

  it('keeps unexpected transport failures retryable rather than stranding a syncing row', async () => {
    const item = await useSyncQueue.getState().enqueue({ kind: 'task_update', data: { id: 'retry-task', status: 'Completed' } }, 'task');
    vi.spyOn(api.tasks, 'updateStatus').mockRejectedValue(new Error('network'));
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 0, failed: 1 });
    expect(useSyncQueue.getState().items[0]).toMatchObject({ clientUuid: item.clientUuid, status: 'error', sync_status: 'failed' });
    expect(useSyncQueue.getState().syncing).toBe(false);
  });

  it('rejects a delayed mock request after a session switch', async () => {
    const result = api.tasks.updateStatus('old-task', 'Completed', 'old-key');
    useAuth.getState().setSession('other-user', 'other-token', 'woliso');
    expect(await result).toMatchObject({ ok: false, status: 403 });
  });
});