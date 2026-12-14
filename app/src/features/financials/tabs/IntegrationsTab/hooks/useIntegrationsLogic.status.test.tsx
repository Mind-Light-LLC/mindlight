import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useIntegrationsLogic } from './useIntegrationsLogic';

const statusData = (timestamp: string, connected: boolean) => ({
  plaid: { connected: false },
  quickbooks: { connected: false },
  stripe: { connected: false, chargesEnabled: false },
  salesforce: { connected, details: { last_synced_at: timestamp } },
  littleGreenLight: { connected: false },
  connectorMeta: {},
});
type StatusResponse = ReturnType<typeof statusData>;
const api = vi.hoisted(() => ({
  checkAllStatuses: vi.fn<() => Promise<StatusResponse>>(),
  salesforceSync: vi.fn<() => Promise<{ error: null }>>(),
}));
vi.mock('@api', () => ({ integrationsApi: api, financialsApi: {} }));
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

const older = statusData('2026-09-01T10:00:00.000Z', true);
const newer = statusData('2026-09-12T10:00:00.000Z', false);
const event = { stopPropagation: vi.fn() };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

const renderForOrg = (id: string | null = 'np-a') =>
  renderHook(({ id: org }: { id: string | null }) => useIntegrationsLogic(org), {
    initialProps: { id },
  });

beforeEach(() => {
  vi.clearAllMocks();
  api.checkAllStatuses.mockReset().mockResolvedValue(older);
  api.salesforceSync.mockReset().mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe('connector status response adoption', () => {
  it('retains B metadata when a previous A status read resolves last', async () => {
    const a = deferred<StatusResponse>();
    const b = deferred<StatusResponse>();
    api.checkAllStatuses.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const { result, rerender } = renderForOrg();
    rerender({ id: 'np-b' });
    await act(async () => {
      b.resolve(newer);
      await b.promise;
    });
    await act(async () => {
      a.resolve(older);
      await a.promise;
    });
    expect(result.current.statuses.salesforce).toBe(false);
    expect(result.current.statuses._sfMeta).toEqual(newer.salesforce.details);
    expect(result.current.statuses._lastSyncedAt?.salesforce).toBe(
      newer.salesforce.details.last_synced_at,
    );
  });

  it('ignores the stale refresh callback from a successful previous-organization sync', async () => {
    const sync = deferred<{ error: null }>();
    api.checkAllStatuses.mockResolvedValueOnce(older).mockResolvedValueOnce(newer);
    api.salesforceSync.mockReturnValueOnce(sync.promise);
    const { result, rerender } = renderForOrg();
    await waitFor(() => expect(result.current.statuses.salesforce).toBe(true));
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.handleSync(event, 'salesforce');
    });
    rerender({ id: 'np-b' });
    await waitFor(() => expect(result.current.statuses.salesforce).toBe(false));
    await act(async () => {
      sync.resolve({ error: null });
      await pending;
    });
    expect(result.current.statuses._sfMeta).toEqual(newer.salesforce.details);
    expect(api.checkAllStatuses).toHaveBeenCalledTimes(2);
    expect(api.checkAllStatuses).toHaveBeenNthCalledWith(2, 'np-b');
    expect(api.salesforceSync).toHaveBeenCalledWith({ nonprofitId: 'np-a', fullSync: false });
  });

  it('retains the newest same-organization request when an older read resolves last', async () => {
    const { result } = renderForOrg();
    await waitFor(() => expect(result.current.statuses.salesforce).toBe(true));
    const first = deferred<StatusResponse>();
    const latest = deferred<StatusResponse>();
    api.checkAllStatuses.mockReturnValueOnce(first.promise).mockReturnValueOnce(latest.promise);
    let firstRead: Promise<void> | undefined;
    let latestRead: Promise<void> | undefined;
    act(() => {
      firstRead = result.current.fetchStatuses();
      latestRead = result.current.fetchStatuses();
    });
    await act(async () => {
      latest.resolve(newer);
      await latestRead;
    });
    await act(async () => {
      first.resolve(older);
      await firstRead;
    });
    expect(result.current.statuses._sfMeta).toEqual(newer.salesforce.details);
    expect(result.current.statuses.salesforce).toBe(false);
  });

  it('clears loaded statuses when context becomes null and ignores a late read', async () => {
    const { result, rerender } = renderForOrg();
    await waitFor(() => expect(result.current.statuses.salesforce).toBe(true));
    const late = deferred<StatusResponse>();
    api.checkAllStatuses.mockReturnValueOnce(late.promise);
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.fetchStatuses();
    });
    rerender({ id: null });
    const cleared = result.current.statuses;
    await act(async () => {
      late.resolve(older);
      await pending;
    });
    expect(cleared).toEqual({});
    expect(result.current.statuses).toEqual({});
    expect(api.checkAllStatuses).toHaveBeenCalledTimes(2);
  });

  it('ignores pending reads and refuses stale refresh callbacks after unmount', async () => {
    const late = deferred<StatusResponse>();
    api.checkAllStatuses.mockReturnValueOnce(late.promise);
    const { result, unmount } = renderForOrg();
    const staleRefresh = result.current.fetchStatuses;
    unmount();
    await act(async () => {
      late.resolve(older);
      await late.promise;
      await staleRefresh();
    });
    expect(api.checkAllStatuses).toHaveBeenCalledTimes(1);
  });

  it('keeps an absent organization empty without reading statuses', async () => {
    const { result } = renderForOrg(null);
    await act(async () => {
      await result.current.fetchStatuses();
    });
    expect(result.current.statuses).toEqual({});
    expect(api.checkAllStatuses).not.toHaveBeenCalled();
  });
});
