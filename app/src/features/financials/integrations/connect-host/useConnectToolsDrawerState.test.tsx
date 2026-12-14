import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '@features/phil';
import { launchDirectConnect, useConnectToolsDrawerState } from './useConnectToolsDrawerState';

const mocks = vi.hoisted(() => ({
  getConnectorReadiness: vi.fn(),
  setConnectorCustody: vi.fn(),
  syncConnector: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      getConnectorReadiness: mocks.getConnectorReadiness,
      setConnectorCustody: mocks.setConnectorCustody,
      syncConnector: mocks.syncConnector,
    },
  };
});

describe('useConnectToolsDrawerState', () => {
  beforeEach(() => {
    mocks.getConnectorReadiness
      .mockReset()
      .mockResolvedValue({ connectors: [], byProvider: {}, source: 'edge' });
    mocks.setConnectorCustody.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    mocks.syncConnector.mockReset().mockResolvedValue({ data: { queued: true }, error: null });
  });

  it('manages stack plan filtering, custody toggles, and chunked sync now', async () => {
    const { result } = renderHook(() =>
      useConnectToolsDrawerState({
        isOpen: true,
        nonprofitId: 'np-1',
        initialStackItems: [
          {
            providerKey: 'quickbooks',
            providerName: 'QuickBooks',
            domain: 'qbo.intuit.com',
            custody: 'mirrored',
          },
          {
            providerKey: 'monday',
            providerName: 'Monday.com',
            domain: 'monday.com',
            custody: 'adopted',
          },
        ],
      }),
    );

    expect(result.current.inStackView).toBe(true);
    expect(result.current.visibleConnectors.map((c) => c.key)).toEqual(['quickbooks', 'monday']);

    act(() => {
      result.current.handleToggleCustody('monday', 'mirrored');
    });
    expect(mocks.setConnectorCustody).toHaveBeenCalledWith('np-1', 'monday', 'mirrored');

    await act(async () => {
      await result.current.handleSyncNow('monday');
    });
    expect(mocks.syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      provider: 'monday',
      fullSync: true,
      chunked: true,
      custody: 'mirrored',
    });

    const events: unknown[] = [];
    const onEvt = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onEvt);
    launchDirectConnect('quickbooks', 'mirrored');
    window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onEvt);
    expect(events).toEqual([
      expect.objectContaining({ provider: 'quickbooks', custody: 'mirrored' }),
    ]);
  });
});
