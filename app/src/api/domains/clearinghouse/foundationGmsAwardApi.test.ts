import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const tableResponses = new Map<string, MockResponse[]>();
let mockUserId: string | null = 'officer-1';

function queue(table: string, data: unknown, error: { message: string } | null = null) {
  const list = tableResponses.get(table) ?? [];
  list.push({ data, error });
  tableResponses.set(table, list);
}

function next(table: string): MockResponse {
  return tableResponses.get(table)?.shift() ?? { data: null, error: null };
}

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    eq: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(next(table)),
    single: () => Promise.resolve(next(table)),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: mockUserId ? { id: mockUserId } : null },
            error: null,
          }),
      },
    },
  },
}));

const {
  createFoundationAdvisedFund,
  createFoundationGrantAward,
  createFoundationGrantTranche,
  listFoundationAdvisedFunds,
  listFoundationGrantAwards,
  listFoundationGrantTranches,
  releaseFoundationGrantTranche,
  updateFoundationGrantAward,
} = await import('./foundationGmsAwardApi');

beforeEach(() => {
  tableResponses.clear();
  mockUserId = 'officer-1';
});

describe('foundationGmsAwardApi', () => {
  it('validates and executes advised fund, award, and tranche queries and mutations', async () => {
    expect((await listFoundationAdvisedFunds('')).error?.message).toMatch(/required/);
    queue('foundation_advised_funds', [{ id: 'fund-1' }]);
    expect((await listFoundationAdvisedFunds('fnd-1')).data).toHaveLength(1);

    queue('foundation_advised_funds', { id: 'fund-1', fund_name: 'Core Fund' });
    const createdFund = await createFoundationAdvisedFund({
      foundationPrincipalId: 'fnd-1',
      fundName: 'Core Fund',
      balanceCents: 1_000_000,
    });
    expect(createdFund.data?.id).toBe('fund-1');

    expect(
      (
        await createFoundationGrantAward({
          foundationPrincipalId: 'fnd-1',
          nonprofitId: 'np-1',
          awardTitle: 'Test Award',
          awardAmountCents: 0,
        })
      ).error?.message,
    ).toMatch(/positive integer/);

    queue('foundation_grant_awards', { id: 'award-1', status: 'staged' });
    expect(
      (
        await createFoundationGrantAward({
          foundationPrincipalId: 'fnd-1',
          nonprofitId: 'np-1',
          awardTitle: 'Test Award',
          awardAmountCents: 500_000,
        })
      ).data?.id,
    ).toBe('award-1');

    queue('foundation_grant_awards', [{ id: 'award-1' }]);
    expect((await listFoundationGrantAwards('fnd-1')).data).toHaveLength(1);

    queue('foundation_grant_awards', { id: 'award-1', status: 'active' });
    expect((await updateFoundationGrantAward('award-1', { status: 'active' })).data?.status).toBe(
      'active',
    );

    queue('foundation_grant_tranches', { id: 'tr-1', status: 'scheduled' });
    expect(
      (
        await createFoundationGrantTranche({
          awardId: 'award-1',
          foundationPrincipalId: 'fnd-1',
          nonprofitId: 'np-1',
          trancheNumber: 1,
          amountCents: 250_000,
          scheduledDate: '2026-06-01',
        })
      ).data?.id,
    ).toBe('tr-1');

    queue('foundation_grant_tranches', [{ id: 'tr-1' }]);
    expect((await listFoundationGrantTranches('fnd-1', 'award-1')).data).toHaveLength(1);

    mockUserId = null;
    expect(
      (await releaseFoundationGrantTranche({ trancheId: 'tr-1', status: 'disbursed' })).error
        ?.message,
    ).toMatch(/Human Program Officer/);
  });
});
