import { beforeEach, describe, expect, it, vi } from 'vitest';

const clientMocks = vi.hoisted(() => ({
  query: vi.fn(),
  invoke: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    query: clientMocks.query,
    invoke: clientMocks.invoke,
    rpc: clientMocks.rpc,
  },
}));

import { financialsIncomeApi } from './financialsIncome';
import { financialsApi } from './financials';

describe('financialsIncomeApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queries non-deleted contributed inventory ordered by as_of_date desc', async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };
    clientMocks.query.mockImplementationOnce(
      (_table: string, builder: (q: typeof chain) => unknown) => {
        builder(chain);
        return Promise.resolve({ data: [{ id: 'inv-1' }], error: null });
      },
    );

    const res = await financialsIncomeApi.listContributedInventory('org-1');

    expect(clientMocks.query).toHaveBeenCalledWith('contributed_inventory', expect.anything());
    expect(chain.select).toHaveBeenCalledWith('*');
    expect(chain.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(chain.is).toHaveBeenCalledWith('deleted_at', null);
    expect(chain.order).toHaveBeenCalledWith('as_of_date', { ascending: false });
    expect(res).toEqual({ data: [{ id: 'inv-1' }], error: null });
  });

  it('invokes finance-orchestrator with manual-entry and create_connector: false for recordIncome', async () => {
    clientMocks.invoke.mockResolvedValueOnce({ data: { ok: true }, error: null });
    const payload = {
      donor: { name: 'Civic Donor' },
      transaction: { external_id: 'ext-1', amount: 5000 },
    };

    await financialsIncomeApi.recordIncome('org-1', payload);

    expect(clientMocks.invoke).toHaveBeenCalledWith('finance-orchestrator', {
      provider: 'manual-entry',
      nonprofit_id: 'org-1',
      payload_type: 'donation',
      create_connector: false,
      payloads: [payload],
    });
  });

  it('exposes recordNetAssetRelease on both financialsIncomeApi and financialsApi', async () => {
    clientMocks.rpc.mockResolvedValueOnce({ data: { id: 'rel-1' }, error: null });

    expect(financialsApi.recordNetAssetRelease).toBe(financialsIncomeApi.recordNetAssetRelease);

    await financialsApi.recordNetAssetRelease({
      nonprofitId: 'org-1',
      fundId: '22222222-2222-4222-8222-222222222222',
      amount: 1200,
      releasedOn: '2026-12-01',
      satisfiedBy: 'time_and_purpose',
      note: 'Q4 milestone completed',
    });

    expect(clientMocks.rpc).toHaveBeenCalledWith('record_net_asset_release', {
      p_nonprofit_id: 'org-1',
      p_fund_id: '22222222-2222-4222-8222-222222222222',
      p_amount: 1200,
      p_released_on: '2026-12-01',
      p_satisfied_by: 'time_and_purpose',
      p_note: 'Q4 milestone completed',
    });
  });
});
