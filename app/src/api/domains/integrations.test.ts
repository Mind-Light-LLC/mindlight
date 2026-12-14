import { beforeEach, describe, expect, it, vi } from 'vitest';
import integrationsApi from './integrations';

vi.mock('@api/client', () => ({
  default: {
    invoke: vi.fn(),
    list: vi.fn(),
    batch: vi.fn(),
    supabase: {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              limit: vi.fn(() => ({
                data: [],
                error: null,
              })),
            })),
            limit: vi.fn(() => ({
              data: [],
              error: null,
            })),
            single: vi.fn(() => ({
              data: null,
              error: null,
            })),
          })),
        })),
      })),
    },
  },
}));

import originalApi from '@api/client';
const api = vi.mocked(originalApi);

describe('integrationsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Canonical connector contract', () => {
    it('connectProvider invokes integration-api with the generic action', async () => {
      await integrationsApi.connectProvider({ nonprofitId: 'np-1', provider: 'bloomerang' });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'connect-provider',
        nonprofitId: 'np-1',
        provider: 'bloomerang',
      });
    });

    it('planConnectorWrite forces confirm:false, so a preview cannot commit', async () => {
      await integrationsApi.planConnectorWrite({
        nonprofitId: 'np-1',
        provider: 'bloomerang',
        operation: 'record_gift',
        payload: { amount: 250 },
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'push-connector-record',
        nonprofitId: 'np-1',
        provider: 'bloomerang',
        operation: 'record_gift',
        payload: { amount: 250 },
        confirm: false,
      });
    });

    it('a confirm smuggled through the params bag cannot flip a preview live', async () => {
      await integrationsApi.planConnectorWrite({
        nonprofitId: 'np-1',
        provider: 'bloomerang',
        operation: 'record_gift',
        payload: { amount: 250 },
        confirm: true,
      } as never);

      expect(api.invoke).toHaveBeenCalledWith(
        'integration-api',
        expect.objectContaining({ confirm: false }),
      );
    });

    it('commitConnectorWrite is the only wrapper that sets confirm:true', async () => {
      await integrationsApi.commitConnectorWrite({
        nonprofitId: 'np-1',
        provider: 'quickbooks',
        operation: 'create_bill',
        payload: { vendor_external_id: '77' },
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'push-connector-record',
        nonprofitId: 'np-1',
        provider: 'quickbooks',
        operation: 'create_bill',
        payload: { vendor_external_id: '77' },
        confirm: true,
      });
    });

    it('getConnectorStatus includes the optional provider', async () => {
      await integrationsApi.getConnectorStatus('np-1', 'salesforce');

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'get-connector-status',
        nonprofitId: 'np-1',
        provider: 'salesforce',
      });
    });

    it('previewModelIntake invokes preview-model-intake without committing', async () => {
      await integrationsApi.previewModelIntake({
        nonprofitId: 'np-1',
        headers: ['Award Title', 'Award Amount'],
        domain: 'grant',
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'preview-model-intake',
        nonprofitId: 'np-1',
        headers: ['Award Title', 'Award Amount'],
        domain: 'grant',
      });
    });

    it('commitCanonicalIntake explicitly sets confirm:true and forwards chunked batch metadata', async () => {
      await integrationsApi.commitCanonicalIntake({
        nonprofitId: 'np-1',
        provider: 'apricot',
        headers: ['Award Title', 'Award Amount'],
        rows: [{ 'Award Title': 'Youth Arts', 'Award Amount': '50000' }],
        domain: 'grant',
        custody: 'adopted',
        sliceIndex: 2,
        totalSlices: 10,
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'commit-canonical-intake',
        nonprofitId: 'np-1',
        provider: 'apricot',
        headers: ['Award Title', 'Award Amount'],
        rows: [{ 'Award Title': 'Youth Arts', 'Award Amount': '50000' }],
        domain: 'grant',
        custody: 'adopted',
        sliceIndex: 2,
        totalSlices: 10,
        confirm: true,
      });
    });

    it('setConnectorCustody invokes set-connector-custody via code-split integrationsHelpers', async () => {
      await integrationsApi.setConnectorCustody('np-1', 'QuickBooks', 'mirrored');

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'set-connector-custody',
        nonprofitId: 'np-1',
        provider: 'quickbooks',
        custody: 'mirrored',
      });
    });

    it('previewConnectorSpecSynthesis forces confirm:false while confirmConnectorSpecSynthesis sets confirm:true', async () => {
      await integrationsApi.previewConnectorSpecSynthesis({
        nonprofitId: 'np-1',
        provider: 'givebutter',
        candidateSpec: { slug: 'givebutter' },
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'synthesize-connector-spec',
        nonprofitId: 'np-1',
        provider: 'givebutter',
        candidateSpec: { slug: 'givebutter' },
        confirm: false,
      });

      await integrationsApi.confirmConnectorSpecSynthesis({
        nonprofitId: 'np-1',
        provider: 'givebutter',
        candidateSpec: { slug: 'givebutter' },
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'synthesize-connector-spec',
        nonprofitId: 'np-1',
        provider: 'givebutter',
        candidateSpec: { slug: 'givebutter' },
        confirm: true,
      });

      await integrationsApi.previewConnectorSpecSynthesis({
        nonprofitId: 'np-1',
        provider: 'submittable',
        captureSource: 'aside_browser',
        samplePayload: { items: [{ submissionId: 'sub-1', projectTitle: 'Arts Grant' }] },
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'synthesize-connector-spec',
        nonprofitId: 'np-1',
        provider: 'submittable',
        captureSource: 'aside_browser',
        samplePayload: { items: [{ submissionId: 'sub-1', projectTitle: 'Arts Grant' }] },
        confirm: false,
      });
    });
  });

  describe('Legacy compatibility wrappers', () => {
    it('quickbooksAuth preserves the legacy authUrl field for older callers', async () => {
      api.invoke.mockResolvedValue({
        data: { url: 'https://qb.example/connect' },
        error: null,
      });

      const result = await integrationsApi.quickbooksAuth({ state: 'xyz' });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'quickbooks-auth',
        state: 'xyz',
      });
      expect(result.data?.url).toBe('https://qb.example/connect');
      expect(result.data?.authUrl).toBe('https://qb.example/connect');
    });

    it('quickbooksCallback derives nonprofitId from OAuth state when omitted', async () => {
      api.invoke.mockResolvedValue({ data: { success: true }, error: null });

      await integrationsApi.quickbooksCallback({
        code: 'qb-code',
        realmId: 'realm-1',
        state: JSON.stringify({ nonprofit_id: 'np-123', return_url: '/dashboard-v2' }),
      });

      expect(api.invoke).toHaveBeenCalledWith('integration-api', {
        action: 'quickbooks-callback',
        code: 'qb-code',
        realmId: 'realm-1',
        state: JSON.stringify({ nonprofit_id: 'np-123', return_url: '/dashboard-v2' }),
        nonprofitId: 'np-123',
      });
    });

    it('lglConnect throws error if result contains error', async () => {
      api.invoke.mockResolvedValue({ error: 'Invalid API Key' });

      await expect(integrationsApi.lglConnect('np-1', 'key-123')).rejects.toThrow(
        'Invalid API Key',
      );
    });

    it('getLglConnection maps single connection to data array', async () => {
      api.invoke.mockResolvedValue({ data: { connection: { id: 'lgl-1' } } });

      const result = await integrationsApi.getLglConnection('np-1');

      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe('lgl-1');
    });

    it('getQuickBooksConnection prefers canonical connector metadata when available', async () => {
      api.invoke.mockResolvedValue({
        data: {
          connection: { id: 'connector-1', provider: 'quickbooks', status: 'connected' },
        },
        error: null,
      });

      const result = await integrationsApi.getQuickBooksConnection('np-1');

      expect(result.data).toEqual([
        { id: 'connector-1', provider: 'quickbooks', status: 'connected' },
      ]);
      expect(api.list).not.toHaveBeenCalled();
    });
  });

  describe('Status aggregation', () => {
    it('checkAllStatuses merges canonical connector review data with legacy fallbacks', async () => {
      api.batch.mockResolvedValue([
        {
          data: {
            connections: [
              {
                id: 'connector-sf',
                provider: 'salesforce',
                status: 'connected',
                is_enabled: true,
                certification_status: 'internal_verified',
                last_synced_at: '2026-03-31T18:00:00.000Z',
              },
              {
                id: 'connector-dp',
                provider: 'donorperfect',
                status: 'draft',
                is_enabled: true,
              },
            ],
          },
        },
        { data: [{ id: 'plaid-1', last_sync_at: '2026-03-30T10:00:00.000Z' }] },
        { data: [] },
        { data: { stripe_account_id: 'acct_1', charges_enabled: true } },
        { data: [{ id: 'sf-1', org_name: 'Legacy Org', total_donations_synced: 42 }] },
        {
          data: [
            { id: 'lgl-1', account_name: 'LGL Org', last_synced_at: '2026-03-29T12:00:00.000Z' },
          ],
        },
        { data: [{ platform: 'twitter' }] },
      ]);

      const status = await integrationsApi.checkAllStatuses('np-1');

      expect(api.batch).toHaveBeenCalled();
      expect(status.plaid.connected).toBe(true);
      expect(status.quickbooks.connected).toBe(false);
      expect(status.salesforce.connected).toBe(true);
      expect(status.salesforce.details?.org_name).toBe('Legacy Org');
      expect(status.salesforce.details?.status).toBe('connected');
      expect(status.salesforce.details?.legacy_details?.total_donations_synced).toBe(42);
      expect(status.littleGreenLight.connected).toBe(true);
      expect(status.social.count).toBe(1);
      expect(status.connectorMeta?.donorperfect?.status).toBe('draft');
    });
    it('getConnectorReadiness prefers explicit top-level porting fields when present', async () => {
      api.invoke.mockResolvedValueOnce({
        data: {
          connectors: [
            {
              provider: 'monday',
              status: 'connected',
              sourceTotals: { items: 250 },
              syncedCounts: { items: 250 },
              syncRunId: 'run_top',
              syncRunStatus: 'completed',
              sliceIndex: 3,
              estimatedSlices: 3,
              quarantinedCount: 1,
              reconciledAmount: 900,
            },
          ],
        },
        error: null,
      });

      const res = await integrationsApi.getConnectorReadiness('np-1');
      expect(res.byProvider.monday).toMatchObject({
        operationalMode: 'api_key_live',
        sourceTotals: { items: 250 },
        syncedCounts: { items: 250 },
        syncRunId: 'run_top',
        syncRunStatus: 'completed',
        sliceIndex: 3,
        estimatedSlices: 3,
        quarantinedCount: 1,
        reconciledAmount: 900,
      });
    });
  });
});
