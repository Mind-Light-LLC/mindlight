import { describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();
const queryMock = vi.fn();
vi.mock('@api/client', () => ({
  default: {
    invoke: (...a: unknown[]) => invokeMock(...a),
    query: (...a: unknown[]) => queryMock(...a),
  },
}));

import { integrationsApi, resolveClientOperationalMode } from './integrations';

describe('integrationsApi.getConnectorReadiness', () => {
  it('maps client modes, normalizes Edge payloads, and falls back on unknown-action error', async () => {
    const spec =
      'plaid:link_live|quickbooks:oauth_live|bloomerang:api_key_live|monday:api_key_live|donorbox:rest_api_key|submittable:rest_api_key|zeffy:rest_api_key|adp:intake_profile_live|link2feed:guided_intake';
    for (const [p, m] of spec.split('|').map((s) => s.split(':')))
      expect(resolveClientOperationalMode(p)).toBe(m);
    expect((await integrationsApi.getConnectorReadiness(' ')).connectors).toEqual([]);

    const list = [
      { provider: 'quickbooks', connected: true, syncedCounts: { accounts: 12, bad: -1 } },
      { provider: 'givebutter', status: 'error', reauthRequired: true },
      { provider: 'lgl', status: 'connected', latest_run: { synced_totals: { gifts: 9 } } },
      {
        provider: 'monday',
        status: 'syncing',
        latest_run: {
          id: 'run_mon_1',
          status: 'running',
          source_totals: { boards: 4, items: 480, donations_amount: 12500.5 },
          synced_totals: { boards: 4, items: 120 },
          errors: [
            { row: 7, reason: 'missing title' },
            { row: 19, reason: 'bad date' },
          ],
          cursor_after: {
            slice_index: 2,
            estimated_slices: 5,
            reconciled_amount: 12500.5,
          },
        },
      },
    ];
    const capabilities = {
      hubspot: { provider: 'hubspot', readinessStatus: 'blocked', reasons: ['Missing secret'] },
    };
    invokeMock.mockResolvedValueOnce({ data: { connections: list, capabilities }, error: null });
    const edge = await integrationsApi.getConnectorReadiness('org-1');
    expect(edge.source).toBe('edge');
    expect(edge.byProvider.quickbooks.syncedCounts).toEqual({ accounts: 12 });
    expect(edge.byProvider.hubspot.operationalMode).toBe('blocked');
    expect(edge.byProvider.hubspot.blockedReason).toBe('Missing secret');
    expect(edge.byProvider['givebutter-crm'].reauthRequired).toBe(true);
    expect(edge.byProvider.littlegreenlight.syncedCounts).toEqual({ gifts: 9 });
    expect(edge.byProvider.monday).toMatchObject({
      operationalMode: 'api_key_live',
      connected: true,
      status: 'syncing',
      syncRunId: 'run_mon_1',
      syncRunStatus: 'running',
      syncedCounts: { boards: 4, items: 120 },
      sourceTotals: { boards: 4, items: 480, donations_amount: 12500.5 },
      sliceIndex: 2,
      estimatedSlices: 5,
      quarantinedCount: 2,
      reconciledAmount: 12500.5,
    });

    const bl = { provider: 'bloomerang', status: 'connected' };
    const zf = { provider: 'zeffy', status: 'error', error_message: '401 Unauthorized' };
    invokeMock.mockResolvedValueOnce({ data: null, error: 'Unknown action' });
    invokeMock.mockResolvedValueOnce({ data: { connections: [bl] }, error: null });
    queryMock.mockResolvedValueOnce({ data: [bl, zf], error: null });
    const fb = await integrationsApi.getConnectorReadiness('org-1');
    expect(fb.source).toBe('fallback');
    expect(fb.byProvider.bloomerang.connected && fb.byProvider.zeffy.reauthRequired).toBe(true);
    expect(fb.byProvider.zeffy.errorMessage).toBe('401 Unauthorized');
  });
});
