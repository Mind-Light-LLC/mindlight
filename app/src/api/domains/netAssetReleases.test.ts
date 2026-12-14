import { beforeEach, describe, expect, it, vi } from 'vitest';

const clientMocks = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    rpc: clientMocks.rpc,
  },
}));

import { netAssetReleasesApi, type NetAssetReleaseRow } from './netAssetReleases';

describe('netAssetReleasesApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls record_net_asset_release with normalized note and returns the created row', async () => {
    const created: NetAssetReleaseRow = {
      id: '11111111-1111-4111-8111-111111111111',
      nonprofit_id: 'org-1',
      tenant_id: 'org-1',
      fund_id: '22222222-2222-4222-8222-222222222222',
      released_on: '2026-12-01',
      amount: 2500,
      satisfied_by: 'purpose',
      note: 'November shelter beds delivered',
      source_system: 'manual',
      source_record_id: null,
      created_at: '2026-12-01T05:00:00Z',
      updated_at: '2026-12-01T05:00:00Z',
      deleted_at: null,
    };
    clientMocks.rpc.mockResolvedValueOnce({ data: created, error: null });

    const res = await netAssetReleasesApi.recordNetAssetRelease({
      nonprofitId: 'org-1',
      fundId: '22222222-2222-4222-8222-222222222222',
      amount: 2500,
      releasedOn: '2026-12-01',
      satisfiedBy: 'purpose',
      note: '  November shelter beds delivered  ',
    });

    expect(clientMocks.rpc).toHaveBeenCalledWith('record_net_asset_release', {
      p_nonprofit_id: 'org-1',
      p_fund_id: '22222222-2222-4222-8222-222222222222',
      p_amount: 2500,
      p_released_on: '2026-12-01',
      p_satisfied_by: 'purpose',
      p_note: 'November shelter beds delivered',
    });
    expect(res).toEqual({ data: created, error: null });
  });

  it('coerces blank or omitted notes to null and surfaces RPC refusals', async () => {
    const err = new Error('Release amount exceeds remaining restricted fund balance');
    clientMocks.rpc.mockResolvedValueOnce({ data: null, error: err });

    const res = await netAssetReleasesApi.recordNetAssetRelease({
      nonprofitId: 'org-1',
      fundId: '22222222-2222-4222-8222-222222222222',
      amount: 99999,
      releasedOn: '2026-12-01',
      satisfiedBy: 'perpetual_spending_policy',
      note: '   ',
    });

    expect(clientMocks.rpc).toHaveBeenCalledWith('record_net_asset_release', {
      p_nonprofit_id: 'org-1',
      p_fund_id: '22222222-2222-4222-8222-222222222222',
      p_amount: 99999,
      p_released_on: '2026-12-01',
      p_satisfied_by: 'perpetual_spending_policy',
      p_note: null,
    });
    expect(res).toEqual({ data: null, error: err });
  });
});
