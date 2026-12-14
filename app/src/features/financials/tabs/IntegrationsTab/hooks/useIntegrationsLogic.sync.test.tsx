import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useIntegrationsLogic } from './useIntegrationsLogic';

type SyncOutcome = { error: unknown };
const api = vi.hoisted(() => ({
  checkAllStatuses: vi.fn<() => Promise<unknown>>(),
  salesforceSync: vi.fn<() => Promise<SyncOutcome>>(),
  quickbooksSync: vi.fn<() => Promise<SyncOutcome>>(),
  plaidSyncTransactions: vi.fn<() => Promise<SyncOutcome>>(),
  lglSync: vi.fn<() => Promise<SyncOutcome>>(),
  syncConnector: vi.fn<() => Promise<SyncOutcome>>(),
}));

vi.mock('@api', () => ({ integrationsApi: api, financialsApi: api }));
vi.mock('../../../integrations/connect-host/useConnectLauncher', () => ({
  useConnectLauncher: () => ({
    connect: vi.fn(),
    showPlaid: false,
    setShowPlaid: vi.fn(),
    showLgl: false,
    setShowLgl: vi.fn(),
    apiKeyProvider: null,
    setApiKeyProvider: vi.fn(),
    connectingStripe: false,
  }),
}));

const timestamp = '2026-09-12T10:00:00.000Z';
const statusData = {
  plaid: { connected: true, details: { last_sync_at: timestamp } },
  quickbooks: { connected: true, details: { last_synced_at: timestamp } },
  stripe: { connected: false, chargesEnabled: false },
  salesforce: { connected: true, details: { last_synced_at: timestamp } },
  littleGreenLight: { connected: true, details: { last_synced_at: timestamp } },
  connectorMeta: {},
};
const methods = {
  salesforce: api.salesforceSync,
  quickbooks: api.quickbooksSync,
  plaid: api.plaidSyncTransactions,
  littlegreenlight: api.lglSync,
  bloomerang: api.syncConnector,
};
const event = { stopPropagation: vi.fn() };

function deferredSync() {
  let resolve!: (value: SyncOutcome) => void;
  const promise = new Promise<SyncOutcome>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

async function mountHook() {
  const hook = renderHook(() => useIntegrationsLogic('np-1'));
  await waitFor(() => expect(hook.result.current.statuses.salesforce).toBe(true));
  return hook;
}

async function sync(result: { current: ReturnType<typeof useIntegrationsLogic> }, key: string) {
  await act(async () => {
    await result.current.handleSync(event, key);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.checkAllStatuses.mockReset().mockResolvedValue(statusData);
  Object.values(methods).forEach((method) => method.mockReset().mockResolvedValue({ error: null }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('manual connector sync recovery', () => {
  it.each([
    ['salesforce', { message: 'Salesforce unavailable.' }, 'Salesforce unavailable.'],
    ['quickbooks', new Error('QuickBooks unavailable.'), 'QuickBooks unavailable.'],
    ['plaid', 'Bank connection expired.', 'Bank connection expired.'],
    ['littlegreenlight', 'Please try later.', 'Please try later.'],
    ['bloomerang', { message: 'Source unavailable.' }, 'Source unavailable.'],
  ] as const)('exposes a returned failure from %s', async (key, error, message) => {
    methods[key].mockResolvedValueOnce({ error });
    const { result } = await mountHook();
    await sync(result, key);
    expect(methods[key]).toHaveBeenCalledTimes(1);
    expect(result.current.syncErrors).toMatchObject({ [key]: message });
    expect(result.current.statuses.salesforce).toBe(true);
    expect(result.current.statuses._lastSyncedAt?.salesforce).toBe(timestamp);
    expect(api.checkAllStatuses).toHaveBeenCalledTimes(1);
  });

  it.each([
    [new Error('Network connection lost.'), 'Network connection lost.'],
    [{ message: 'Provider request failed.' }, 'Provider request failed.'],
    ['Sync interrupted.', 'Sync interrupted.'],
    [undefined, 'Could not complete the sync.'],
    [{ message: '   ' }, 'Could not complete the sync.'],
  ] as const)('exposes thrown failures with a readable fallback: %s', async (error, message) => {
    api.salesforceSync.mockRejectedValueOnce(error);
    const { result } = await mountHook();
    await sync(result, 'salesforce');
    expect(result.current.syncErrors).toMatchObject({ salesforce: message });
    expect(result.current.syncing.has('salesforce')).toBe(false);
  });

  it('clears only the retried provider and blocks an immediate duplicate while pending', async () => {
    const retry = deferredSync();
    api.salesforceSync
      .mockResolvedValueOnce({ error: 'Salesforce failed.' })
      .mockReturnValueOnce(retry.promise);
    api.quickbooksSync.mockResolvedValueOnce({ error: 'QuickBooks failed.' });
    const { result } = await mountHook();
    await sync(result, 'salesforce');
    await sync(result, 'quickbooks');
    expect(result.current.syncErrors).toMatchObject({
      salesforce: 'Salesforce failed.',
      quickbooks: 'QuickBooks failed.',
    });

    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.handleSync(event, 'salesforce');
      void result.current.handleSync(event, 'salesforce');
    });
    expect(api.salesforceSync).toHaveBeenCalledTimes(2);
    expect(result.current.syncing.has('salesforce')).toBe(true);
    expect(result.current.syncErrors.salesforce).toBeUndefined();
    expect(result.current.syncErrors.quickbooks).toBe('QuickBooks failed.');

    await act(async () => {
      retry.resolve({ error: null });
      await pending;
    });
    expect(result.current.syncing.has('salesforce')).toBe(false);
    expect(result.current.syncErrors.salesforce).toBeUndefined();
    expect(result.current.syncErrors.quickbooks).toBe('QuickBooks failed.');
    expect(api.checkAllStatuses).toHaveBeenCalledTimes(2);
  });

  it('keeps another provider pending and preserves both failures when requests overlap', async () => {
    const salesforce = deferredSync();
    const quickbooks = deferredSync();
    api.salesforceSync.mockReturnValueOnce(salesforce.promise);
    api.quickbooksSync.mockReturnValueOnce(quickbooks.promise);
    const { result } = await mountHook();
    let first: Promise<void> | undefined;
    let second: Promise<void> | undefined;
    act(() => {
      first = result.current.handleSync(event, 'salesforce');
      second = result.current.handleSync(event, 'quickbooks');
    });
    await act(async () => {
      salesforce.resolve({ error: 'First failed.' });
      await first;
    });
    expect(result.current.syncing.has('salesforce')).toBe(false);
    expect(result.current.syncing.has('quickbooks')).toBe(true);
    await act(async () => {
      quickbooks.resolve({ error: 'Second failed.' });
      await second;
    });
    expect(result.current.syncErrors).toMatchObject({
      salesforce: 'First failed.',
      quickbooks: 'Second failed.',
    });
    expect(result.current.syncing.size).toBe(0);
  });

  it('refreshes existing status after success without adding an error', async () => {
    const { result } = await mountHook();
    await sync(result, 'plaid');
    expect(api.plaidSyncTransactions).toHaveBeenCalledWith({ nonprofitId: 'np-1' });
    expect(api.checkAllStatuses).toHaveBeenCalledTimes(2);
    expect(result.current.syncErrors.plaid).toBeUndefined();
    expect(result.current.syncing.size).toBe(0);
  });

  it('does not carry a provider failure into another organization', async () => {
    api.salesforceSync.mockResolvedValueOnce({ error: 'Failure for the first organization.' });
    const { result, rerender } = renderHook(({ id }) => useIntegrationsLogic(id), {
      initialProps: { id: 'np-1' },
    });
    await sync(result, 'salesforce');
    expect(result.current.syncErrors.salesforce).toBe('Failure for the first organization.');
    rerender({ id: 'np-2' });
    expect(result.current.syncErrors.salesforce).toBeUndefined();
    await sync(result, 'salesforce');
    expect(api.salesforceSync).toHaveBeenLastCalledWith({ nonprofitId: 'np-2', fullSync: false });
  });

  it('isolates a late failure and pending lock after the organization changes', async () => {
    const late = deferredSync();
    api.salesforceSync
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce({ error: 'Current organization failed.' });
    const { result, rerender } = renderHook(({ id }) => useIntegrationsLogic(id), {
      initialProps: { id: 'np-1' },
    });
    let first: Promise<void> | undefined;
    act(() => {
      first = result.current.handleSync(event, 'salesforce');
    });
    try {
      rerender({ id: 'np-2' });
      expect(result.current.syncing.has('salesforce')).toBe(false);
      await sync(result, 'salesforce');
      expect(result.current.syncErrors.salesforce).toBe('Current organization failed.');
    } finally {
      await act(async () => {
        late.resolve({ error: 'Previous organization failed.' });
        await first;
      });
    }
    expect(result.current.syncErrors.salesforce).toBe('Current organization failed.');
    expect(api.salesforceSync).toHaveBeenCalledTimes(2);
  });

  it('does not sync without an organization context', async () => {
    const { result } = renderHook(() => useIntegrationsLogic(null));
    await sync(result, 'salesforce');
    expect(api.salesforceSync).not.toHaveBeenCalled();
    expect(api.checkAllStatuses).not.toHaveBeenCalled();
  });
});
