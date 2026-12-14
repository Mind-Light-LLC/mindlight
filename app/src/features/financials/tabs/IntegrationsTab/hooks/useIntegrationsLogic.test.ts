import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useIntegrationsLogic } from './useIntegrationsLogic';

const api = vi.hoisted(() => ({
  checkAllStatuses: vi.fn(),
  salesforceSync: vi.fn(),
  quickbooksSync: vi.fn(),
  plaidSyncTransactions: vi.fn(),
  lglSync: vi.fn(),
  syncConnector: vi.fn(),
}));

const launcher = vi.hoisted(() => ({
  connect: vi.fn(),
  showPlaid: false,
  setShowPlaid: vi.fn(),
  showLgl: false,
  setShowLgl: vi.fn(),
  apiKeyProvider: null as string | null,
  setApiKeyProvider: vi.fn(),
  connectingStripe: false,
}));

vi.mock('@api', () => ({ integrationsApi: api, financialsApi: api }));
vi.mock('../../../integrations/connect-host/useConnectLauncher', () => ({
  useConnectLauncher: () => launcher,
}));

const statusPayload = {
  plaid: { connected: true, details: { transactions_last_synced_at: '2026-10-01T00:00:00Z' } },
  quickbooks: { connected: false, details: null },
  stripe: { connected: true, chargesEnabled: true },
  salesforce: { connected: false, details: null },
  littleGreenLight: { connected: false, details: null },
  connectorMeta: {
    donorbox_custom: {
      is_enabled: true,
      status: 'connected',
      last_synced_at: '2026-10-02T00:00:00Z',
    },
    disabled_conn: {
      is_enabled: false,
      status: 'disconnected',
      latest_run: { started_at: '2026-10-03T00:00:00Z' },
    },
  },
};

describe('useIntegrationsLogic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.checkAllStatuses.mockResolvedValue(statusPayload);
    api.syncConnector.mockResolvedValue({ error: null });
    api.salesforceSync.mockResolvedValue({ error: null });
    api.quickbooksSync.mockResolvedValue({ error: null });
    api.plaidSyncTransactions.mockResolvedValue({ error: null });
    api.lglSync.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    cleanup();
  });

  it('loads connectorMeta statuses and routes dynamic provider keys through syncConnector', async () => {
    const { result } = renderHook(() => useIntegrationsLogic('np-1'));

    await waitFor(() => {
      expect(result.current.statuses.donorbox_custom).toBe(true);
    });
    expect(result.current.statuses.disabled_conn).toBe(false);
    expect(result.current.statuses.stripe).toBe(true);

    const stopPropagation = vi.fn();
    await act(async () => {
      await result.current.handleSync({ stopPropagation }, 'donorbox_custom');
    });

    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(api.syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      provider: 'donorbox_custom',
      fullSync: false,
    });
  });

  it('routes handleReconnect for littlegreenlight and API key providers', async () => {
    const { result } = renderHook(() => useIntegrationsLogic('np-1'));
    await waitFor(() => expect(api.checkAllStatuses).toHaveBeenCalled());

    act(() => {
      result.current.handleReconnect('littlegreenlight');
    });
    expect(launcher.setShowLgl).toHaveBeenCalledWith(true);

    act(() => {
      result.current.handleReconnect('bloomerang');
    });
    expect(launcher.setApiKeyProvider).toHaveBeenCalledWith('bloomerang');
  });
});
