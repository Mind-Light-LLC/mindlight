import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  grantsList: vi.fn(),
  listAllDonations: vi.fn(),
  programsList: vi.fn(),
  listTransactions: vi.fn(),
  listFunds: vi.fn(),
}));

vi.mock('@api/domains/grants', () => ({
  grantsApi: { list: h.grantsList },
}));

vi.mock('@api/domains/financials', () => ({
  financialsApi: {
    listAllDonations: h.listAllDonations,
    listDonations: h.listAllDonations,
    listTransactions: h.listTransactions,
    listFunds: h.listFunds,
  },
}));

vi.mock('@api/domains/programs', () => ({
  programsApi: { list: h.programsList },
}));

import { loadCustomViewSnapshot } from './customViewSnapshots';

describe('loadCustomViewSnapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty snapshot when org id is missing', async () => {
    expect(await loadCustomViewSnapshot('', 'grants_portfolio')).toEqual({});
    expect(h.grantsList).not.toHaveBeenCalled();
  });

  it('maps grant, donation, program, and finance datasets through @api barrels', async () => {
    h.grantsList.mockResolvedValue({
      data: [
        {
          id: 'g1',
          title: 'Youth Stem',
          funder_name: 'Civic Trust',
          stage: 'awarded',
          amount_requested: 25000,
        },
      ],
    });
    h.listAllDonations.mockResolvedValue({
      data: [{ id: 'd1', donor_name: 'Priya S.', amount: 6000, payment_method: 'ach' }],
    });
    h.programsList.mockResolvedValue({
      data: { programs: [{ id: 'p1', name: 'After School', enrolled_count: 18, capacity: 25 }] },
    });
    h.listTransactions.mockResolvedValue({
      data: [
        { transaction_date: '2026-10-01', amount: 10000, type: 'income', category: 'grants' },
        { transaction_date: '2026-10-15', amount: 4000, type: 'expense', department: 'programs' },
      ],
    });
    h.listFunds.mockResolvedValue({ data: [{ balance: 16000 }] });

    const [grants, donations, programs, finance] = await Promise.all([
      loadCustomViewSnapshot('org-1', 'grants_portfolio'),
      loadCustomViewSnapshot('org-1', 'donations_ledger'),
      loadCustomViewSnapshot('org-1', 'programs_enrollment'),
      loadCustomViewSnapshot('org-1', 'finance_cash_flow'),
    ]);
    expect(grants.grants?.[0]).toMatchObject({
      id: 'g1',
      funderName: 'Civic Trust',
      status: 'awarded',
      amount: 25000,
    });
    expect(donations.donations?.[0]).toMatchObject({
      id: 'd1',
      donorName: 'Priya S.',
      tier: 'leadership',
      amount: 6000,
    });
    expect(programs.programs?.[0]).toMatchObject({
      id: 'p1',
      programKind: 'community',
      enrolledCount: 18,
      capacityCount: 25,
    });
    expect(finance.financeMonths?.[0]).toMatchObject({
      month: '2026-10',
      netAmount: 6000,
      runwayMonths: 4,
      category: 'grants',
      department: 'programs',
    });
  });

  it('degrades to an empty snapshot when an @api call rejects', async () => {
    h.grantsList.mockRejectedValue(new Error('offline'));
    expect(await loadCustomViewSnapshot('org-1', 'grants_portfolio')).toEqual({});
  });

  it('maps live grant_name and beneficiaries_served columns', async () => {
    h.grantsList.mockResolvedValue({
      data: [{ id: 'g2', grant_name: 'Arts Recovery', funder_name: 'City Arts', stage: 'open' }],
    });
    h.programsList.mockResolvedValue({
      data: [{ id: 'p2', name: 'Mural Lab', beneficiaries_served: 42, capacity: 60 }],
    });
    const [grants, programs] = await Promise.all([
      loadCustomViewSnapshot('org-1', 'grants_portfolio'),
      loadCustomViewSnapshot('org-1', 'programs_enrollment'),
    ]);
    expect(grants.grants?.[0]?.title).toBe('Arts Recovery');
    expect(programs.programs?.[0]?.enrolledCount).toBe(42);
  });
});
