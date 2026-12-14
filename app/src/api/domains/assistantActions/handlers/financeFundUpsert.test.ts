import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateWhere: vi.fn(),
  listFunds: vi.fn(),
  createFund: vi.fn(),
  recordFact: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    updateWhere: (...args: unknown[]) => mocks.updateWhere(...args),
  },
}));

vi.mock('../../financialsFunds', () => ({
  financialsFundsApi: {
    listFunds: (...args: unknown[]) => mocks.listFunds(...args),
    createFund: (...args: unknown[]) => mocks.createFund(...args),
  },
}));

vi.mock('../../orgAssertions', () => ({
  orgAssertionsApi: {
    recordFact: (...args: unknown[]) => mocks.recordFact(...args),
  },
}));

import { handleFundUpsert } from './financeFundUpsert';

describe('handleFundUpsert', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listFunds.mockResolvedValue({ data: [], error: null });
    mocks.createFund.mockImplementation(async (data: Record<string, unknown>) => ({
      data: [{ id: 'fund-created', ...data }],
      error: null,
    }));
    mocks.updateWhere.mockResolvedValue({ error: null });
    mocks.recordFact.mockResolvedValue({ data: { id: 'fact-1' }, error: null });
  });

  it('requires an active organization and a fund name when creating', async () => {
    const noOrg = await handleFundUpsert(
      { name: 'Ops', net_asset_class: 'without_donor_restrictions' },
      '  ',
    );
    expect(noOrg.success).toBe(false);

    const noName = await handleFundUpsert(
      { net_asset_class: 'without_donor_restrictions' },
      'org-1',
    );
    expect(noName.success).toBe(false);
  });

  it('validates status, expires_at format, listFunds failures, create failures, update failures, and assertion failures', async () => {
    const badStatus = await handleFundUpsert(
      { name: 'Fund A', net_asset_class: 'without_donor_restrictions', status: 'archived' },
      'org-1',
    );
    expect(badStatus.success).toBe(false);

    const badExpires = await handleFundUpsert(
      { name: 'Fund A', net_asset_class: 'without_donor_restrictions', expires_at: '12/31/2026' },
      'org-1',
    );
    expect(badExpires.success).toBe(false);

    mocks.listFunds.mockResolvedValueOnce({ data: null, error: new Error('db down') });
    const readFail = await handleFundUpsert(
      { name: 'Fund A', net_asset_class: 'without_donor_restrictions' },
      'org-1',
    );
    expect(readFail.success).toBe(false);
    expect(readFail.message).toContain('db down');

    mocks.createFund.mockResolvedValueOnce({ data: null, error: { message: 'insert denied' } });
    const createFail = await handleFundUpsert(
      {
        name: 'Fund A',
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'time',
        designation_label: 'FY27 Grant',
        description: 'Time restricted',
        program_id: 'prog-1',
        expires_at: '2027-06-30',
        status: 'active',
      },
      'org-1',
    );
    expect(createFail.success).toBe(false);
    expect(createFail.message).toContain('insert denied');

    mocks.listFunds.mockResolvedValueOnce({
      data: [{ id: 'fund-existing', name: 'Fund A', balance: 300 }],
      error: null,
    });
    mocks.updateWhere.mockResolvedValueOnce({ error: { message: 'rls blocked' } });
    const updFail = await handleFundUpsert(
      {
        fund_id: 'FUND-EXISTING',
        net_asset_class: 'without_donor_restrictions',
        designation_label: null,
        description: 'Updated notes',
        program_id: null,
        expires_at: '2027-12-31',
        status: 'closed',
      },
      'org-1',
    );
    expect(updFail.success).toBe(false);
    expect(updFail.message).toContain('rls blocked');

    mocks.recordFact.mockResolvedValueOnce({ data: null, error: new Error('hash conflict') });
    const provFail = await handleFundUpsert(
      {
        name: 'Endowment',
        net_asset_class: 'with_donor_restrictions',
        restriction_type: 'perpetual',
        balance: '100000',
        evidence_quote: 'Endowment corpus $100,000',
        source_location: 'Note 9, p. 18',
      },
      'org-1',
    );
    expect(provFail.success).toBe(false);
    expect(provFail.message).toContain('hash conflict');
  });
});
