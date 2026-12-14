import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useOrgSnapshot } from './useOrgSnapshot';

// ── Helpers ────────────────────────────────────────────────────────────────
const makeQueryClient = () => {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
};

const makeWrapper = (qc: QueryClient) => {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
};

// ── Tests ──────────────────────────────────────────────────────────────────
describe('useOrgSnapshot', () => {
  it('returns null snapshot when nonprofitId is undefined', () => {
    const qc = makeQueryClient();

    const { result } = renderHook(() => useOrgSnapshot(undefined), {
      wrapper: makeWrapper(qc),
    });

    expect(result.current.snapshot).toBeNull();
    expect(result.current.isReady).toBe(false);
  });

  it('assembles snapshot from cached data', async () => {
    const qc = makeQueryClient();

    // Pre-populate caches
    qc.setQueryData(
      ['donations', 'list', 'np-1'],
      [
        {
          id: 'd1',
          amount: '500',
          status: 'completed',
          donor_id: 'u1',
          is_recurring: true,
          created_at: new Date().toISOString(),
        },
        {
          id: 'd2',
          amount: '300',
          status: 'completed',
          donor_id: 'u2',
          is_recurring: false,
          created_at: new Date().toISOString(),
        },
      ],
    );

    qc.setQueryData(
      ['grants', 'list', 'np-1'],
      [
        { id: 'g1', status: 'awarded', amount_awarded: '10000' },
        { id: 'g2', status: 'submitted' },
        { id: 'g3', status: 'rejected' },
      ],
    );

    qc.setQueryData(
      ['campaigns', 'list', 'np-1'],
      [{ id: 'c1', status: 'active', goal: '5000', raised: '3000' }],
    );

    qc.setQueryData(
      ['funds', 'list', 'np-1'],
      [
        { id: 'f1', type: 'unrestricted', balance: '15000' },
        { id: 'f2', type: 'temporarily', balance: '5000' },
      ],
    );

    qc.setQueryData(
      ['goals', 'list', 'np-1'],
      [{ id: 'go1', status: 'active', target_amount: '10000', current_amount: '7500' }],
    );

    qc.setQueryData(
      ['programs', 'list', 'np-1'],
      [{ id: 'p1', status: 'active', budget: '50000', beneficiaries_served: 200 }],
    );

    qc.setQueryData(
      ['team', 'list', 'np-1'],
      [
        { id: 't1', role: 'admin' },
        { id: 't2', role: 'staff' },
        { id: 't3', role: 'staff' },
      ],
    );

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 30);
    qc.setQueryData(
      ['events', 'list', 'np-1'],
      [{ id: 'e1', event_date: futureDate.toISOString(), actual_revenue: '1000' }],
    );

    const { result } = renderHook(() => useOrgSnapshot('np-1'), {
      wrapper: makeWrapper(qc),
    });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    const s = result.current.snapshot!;

    // Verify structure
    expect(s.nonprofitId).toBe('np-1');
    expect(s.generatedAt).toBeDefined();

    // Financials
    expect(s.financials.totalDonationsYTD).toBe(800); // 500 + 300
    expect(s.financials.donorCount).toBe(2);
    expect(s.financials.recurringDonorCount).toBe(1);
    expect(s.financials.totalGrantsAwarded).toBe(10000);
    expect(s.financials.grantsPipelineCount).toBe(1); // 'submitted'
    expect(s.financials.grantSuccessRate).toBe(50); // 1 awarded / 2 decided
    expect(s.financials.totalCashPosition).toBe(20000);
    expect(s.financials.fundBreakdown.unrestricted).toBe(15000);
    expect(s.financials.fundBreakdown.temporarily).toBe(5000);

    // Campaigns
    expect(s.campaigns.activeCount).toBe(1);
    expect(s.campaigns.totalGoal).toBe(5000);
    expect(s.campaigns.totalRaised).toBe(3000);
    expect(s.campaigns.percentToGoal).toBe(60);

    // Programs
    expect(s.programs.activeCount).toBe(1);
    expect(s.programs.totalBudget).toBe(50000);
    expect(s.programs.totalBeneficiaries).toBe(200);

    // Team
    expect(s.team.totalMembers).toBe(3);
    expect(s.team.roles).toEqual({ admin: 1, staff: 2 });

    // Events
    expect(s.events.upcomingCount).toBe(1);
    expect(s.events.totalRevenue).toBe(1000);

    // Goals
    expect(s.goals.totalGoals).toBe(1);
    expect(s.goals.averageProgress).toBe(75);
  });

  it('returns empty data when caches are empty', async () => {
    const qc = makeQueryClient();

    const { result } = renderHook(() => useOrgSnapshot('np-empty'), {
      wrapper: makeWrapper(qc),
    });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    const s = result.current.snapshot!;

    expect(s.financials.totalDonationsYTD).toBe(0);
    expect(s.financials.donorCount).toBe(0);
    expect(s.financials.totalGrantsAwarded).toBe(0);
    expect(s.campaigns.activeCount).toBe(0);
    expect(s.programs.activeCount).toBe(0);
    expect(s.team.totalMembers).toBe(0);
    expect(s.events.upcomingCount).toBe(0);
    expect(s.goals.totalGoals).toBe(0);
  });

  it('sums awarded grants from amount_requested when rows carry no amount_awarded', async () => {
    const qc = makeQueryClient();

    // Shaped like real `nonprofit_grants` rows: the table has no amount_awarded
    // column, so an awarded grant's amount is its amount_requested.
    qc.setQueryData(
      ['grants', 'list', 'np-2'],
      [
        { id: 'g1', status: 'awarded', amount_requested: '40000' },
        { id: 'g2', status: 'awarded', amount_requested: 10000 },
        { id: 'g3', status: 'submitted', amount_requested: 200000 },
        { id: 'g4', status: 'declined', amount_requested: 75000 },
        { id: 'g5', status: 'awarded', amount_requested: 'not recorded' },
      ],
    );

    const { result } = renderHook(() => useOrgSnapshot('np-2'), {
      wrapper: makeWrapper(qc),
    });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    const s = result.current.snapshot!;
    expect(s.financials.totalGrantsAwarded).toBe(50000);
    expect(s.financials.grantsPipelineCount).toBe(1); // 'submitted'
    expect(s.financials.grantSuccessRate).toBe(75); // 3 awarded / 4 decided
  });
});
