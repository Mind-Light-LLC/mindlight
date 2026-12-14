import { describe, expect, it, vi } from 'vitest';
import api from '@api/client';
import {
  CLIENT_MODES,
  buildUniversalChunkedSyncRequest,
  loadConnectorReadinessImpl,
  normEntry,
  resolveDefaultConnectorCustody,
  setConnectorCustodyImpl,
} from './integrationsHelpers';

vi.mock('@api/client', () => ({
  default: {
    invoke: vi.fn().mockResolvedValue({
      data: {
        connections: [
          {
            provider: 'monday',
            status: 'syncing',
            is_enabled: true,
            custody_mode: 'adopted',
            latest_run: {
              id: 'run_mo_1',
              status: 'running',
              source_totals: { grants: 412, items: 13868 },
              synced_totals: { grants: 412, items: 9000 },
              cursor_after: { slice_index: 5, estimated_slices: 8, quarantined_count: 1 },
            },
          },
        ],
      },
      error: null,
    }),
    batch: vi.fn(),
    supabase: {},
  },
}));

describe('integrationsHelpers', () => {
  it('normalizes status entries and unpacks live sync_run porting telemetry and custody for Monday.com', async () => {
    expect(CLIENT_MODES.monday).toBe('api_key_live');
    const entry = normEntry({ status: 'syncing', is_enabled: true }, 'monday', 'syncing');
    expect(entry.connected).toBe(true);

    const res = await loadConnectorReadinessImpl(
      'np-1',
      async () => [],
      async () => [],
    );
    expect(res.source).toBe('edge');
    expect(res.byProvider.monday?.operationalMode).toBe('api_key_live');
    expect(res.byProvider.monday?.custody).toBe('adopted');
    expect(res.byProvider.monday?.sourceTotals).toEqual({ grants: 412, items: 13868 });
    expect(res.byProvider.monday?.syncedCounts).toEqual({ grants: 412, items: 9000 });
    expect(res.byProvider.monday?.sliceIndex).toBe(5);
    expect(res.byProvider.monday?.estimatedSlices).toBe(8);
    expect(res.byProvider.monday?.quarantinedCount).toBe(1);
  });

  it('resolves default custody, builds universal chunked sync payloads, and sets custody via integration-api', async () => {
    expect(resolveDefaultConnectorCustody('QuickBooks')).toBe('mirrored');
    expect(resolveDefaultConnectorCustody('plaid')).toBe('mirrored');
    expect(resolveDefaultConnectorCustody('stripe')).toBe('mirrored');
    expect(resolveDefaultConnectorCustody('salesforce')).toBe('adopted');
    expect(resolveDefaultConnectorCustody('bloomerang')).toBe('adopted');

    expect(buildUniversalChunkedSyncRequest('np-1', 'QuickBooks')).toEqual({
      nonprofitId: 'np-1',
      provider: 'quickbooks',
      fullSync: true,
      chunked: true,
      custody: 'mirrored',
    });
    expect(
      buildUniversalChunkedSyncRequest('np-1', 'HubSpot', {
        custody: 'adopted',
        extra: { mode: 'full' },
      }),
    ).toEqual({
      nonprofitId: 'np-1',
      provider: 'hubspot',
      fullSync: true,
      chunked: true,
      custody: 'adopted',
      mode: 'full',
    });

    await setConnectorCustodyImpl('np-1', 'Salesforce', 'adopted');
    expect(api.invoke).toHaveBeenCalledWith('integration-api', {
      action: 'set-connector-custody',
      nonprofitId: 'np-1',
      provider: 'salesforce',
      custody: 'adopted',
    });
  });
});
