import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connectorVaultApi as v } from './connectorVaultApi';
import { integrationsApi } from './integrations';

const inv = vi.hoisted(() => vi.fn());
vi.mock('@api/client', () => ({
  api: { invoke: (...a: unknown[]) => inv(...a) },
  default: { invoke: (...a: unknown[]) => inv(...a), query: vi.fn() },
}));
const ok = (data: unknown) => inv.mockResolvedValueOnce({ data, error: null });
const has = (action: string, extra = {}) =>
  expect(inv).toHaveBeenLastCalledWith('integration-api', {
    action,
    nonprofitId: 'np_1',
    ...extra,
  });

describe('connectorVaultApi', () => {
  beforeEach(() => inv.mockReset());

  it('invokes integration-api for vault actions and readiness fields', async () => {
    ok({ operational: true });
    await expect(v.testConnector('np_1', 'zeffy')).resolves.toEqual({ operational: true });
    has('test-connector', { provider: 'zeffy' });
    ok({ items: [] });
    await v.getConnectorVaultSummary('np_1', 'zeffy');
    has('get-connector-vault-summary', { provider: 'zeffy' });
    ok({ error: 'Token revoked' });
    await expect(
      v.disconnectWithOptions('np_1', 'zeffy', { purgeSyncedRecords: true }),
    ).rejects.toThrow('Token revoked');

    const row = {
      provider: 'zeffy',
      status: 'connected',
      key_hint: '••••89ab',
      verification_state: 'verified',
      allowed_host: 'api.zeffy.com',
    };
    ok({ connectors: [row] });
    const res = await integrationsApi.getConnectorReadiness('np_1');
    expect(res.byProvider.zeffy).toMatchObject({
      keyHint: '••••89ab',
      verificationState: 'verified',
      allowedHost: 'api.zeffy.com',
    });
  });
});
