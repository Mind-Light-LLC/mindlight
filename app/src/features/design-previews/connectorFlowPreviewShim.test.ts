import { describe, expect, it } from 'vitest';
import { integrationsApi } from '@api';
import api from '@api/client';
import { PREVIEW_NONPROFIT_ID } from './connectorFlowPreviewFixtures';
import { installConnectorFlowPreviewShim } from './connectorFlowPreviewShim';

describe('installConnectorFlowPreviewShim', () => {
  it('intercepts integration-api invokes and readiness calls without live DB traffic and restores on cleanup', async () => {
    const origReadiness = integrationsApi.getConnectorReadiness;
    const cleanup = installConnectorFlowPreviewShim(new Set(['quickbooks']));

    try {
      const readiness = await integrationsApi.getConnectorReadiness(PREVIEW_NONPROFIT_ID);
      expect(readiness.byProvider.quickbooks?.connected).toBe(true);
      expect(readiness.byProvider.plaid?.connected).toBe(false);

      const vault = await api.invoke<Record<string, unknown>>('integration-api', {
        action: 'get-connector-vault-summary',
        nonprofitId: PREVIEW_NONPROFIT_ID,
      });
      expect(vault.error).toBeNull();
      expect(Array.isArray(vault.data?.items)).toBe(true);

      const connectRes = await api.invoke<Record<string, unknown>>('integration-api', {
        action: 'connect-provider',
        provider: 'bloomerang',
        nonprofitId: PREVIEW_NONPROFIT_ID,
      });
      expect(connectRes.error).toBeNull();

      const updated = await integrationsApi.getConnectorReadiness(PREVIEW_NONPROFIT_ID);
      expect(updated.byProvider.bloomerang?.connected).toBe(true);
    } finally {
      cleanup();
    }

    expect(integrationsApi.getConnectorReadiness).toBe(origReadiness);
  });
});
