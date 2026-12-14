import { describe, it, expect } from 'vitest';
import {
  roundCurrency,
  calculateDonationSplit,
  calculateStripeFees,
  calculateGrossForTargetNet,
  aggregateByCategory,
  sumTransactionsInRange,
  calculateExpenseTotals,
  calculateBurnRate,
  calculateRunway,
  calculateOverduePledges,
  calculateSecuredPledges,
  calculateCampaignProgress,
  calculateDonationStats,
  calculateGoalProgress,
  calculateFundTotals,
  calculateGrantStats,
  applicationsNotOnTheBooks,
  parseLedgerDate,
  calculateBudgetVariance,
  calculateRefundAllocation,
} from './financial';

describe('financial', () => {
  describe('roundCurrency', () => {
    it('rounds to 2 decimals', () => {
      expect(roundCurrency(10.125)).toBe(10.13);
      expect(roundCurrency(0.1 + 0.2)).toBe(0.3);
    });
  });

  describe('calculateDonationSplit', () => {
    it('returns empty for no ids', () => expect(calculateDonationSplit(100, [])).toEqual([]));
    it('full amount for single', () => {
      expect(calculateDonationSplit(100, ['np1'])).toEqual([{ nonprofitId: 'np1', amount: 100 }]);
    });
    it('splits evenly', () => {
      const r = calculateDonationSplit(100, ['a', 'b']);
      expect(r[0].amount).toBe(50);
    });
    it('handles penny remainder', () => {
      const r = calculateDonationSplit(100, ['a', 'b', 'c']);
      expect(r[2].amount).toBe(33.34);
      expect(roundCurrency(r.reduce((s, x) => s + x.amount, 0))).toBe(100);
    });
  });

  describe('calculateStripeFees', () => {
    it('standard fee', () => {
      const r = calculateStripeFees(100);
      expect(r.fee).toBe(3.2);
      expect(r.net).toBe(96.8);
    });
    it('zero returns zeros', () =>
      expect(calculateStripeFees(0)).toEqual({ gross: 0, fee: 0, net: 0 }));
  });

  describe('calculateGrossForTargetNet', () => {
    it('inverse of fees', () => {
      const gross = calculateGrossForTargetNet(100);
      expect(calculateStripeFees(gross).net).toBeCloseTo(100, 0);
    });
    it('zero returns 0', () => expect(calculateGrossForTargetNet(0)).toBe(0));
  });

  describe('aggregateByCategory', () => {
    it('aggregates by category', () => {
      const txns = [
        { amount: 100, category: 'Rent', transaction_type: 'expense' },
        { amount: 50, category: 'Rent', transaction_type: 'expense' },
        { amount: 200, category: 'Supplies', transaction_type: 'expense' },
      ];
      const r = aggregateByCategory(txns, 'expense');
      expect(r.total).toBe(350);
      expect(r.byCategory.rent.amount).toBe(150);
    });
    it('handles null', () => expect(aggregateByCategory(null).total).toBe(0));
  });

  describe('sumTransactionsInRange', () => {
    it('sums in range', () => {
      const txns = [
        { amount: 100, transaction_date: '2026-01-15', transaction_type: 'expense' },
        { amount: 200, transaction_date: '2026-06-15', transaction_type: 'expense' },
      ];
      expect(sumTransactionsInRange(txns, new Date('2026-01-01'), new Date('2026-12-31'))).toBe(
        300,
      );
      expect(
        sumTransactionsInRange(txns, new Date('2026-01-01'), new Date('2026-03-01'), 'expense'),
      ).toBe(100);
    });

    it('counts a DATE string on the first of the window in any timezone (FIN-1)', () => {
      const txns = [
        { amount: 100, transaction_date: '2026-02-01', transaction_type: 'income' },
        { amount: 50, transaction_date: '2026-01-31', transaction_type: 'income' },
      ];
      // Local-time bounds, as the real callers build them.
      const feb = sumTransactionsInRange(txns, new Date(2026, 1, 1), new Date(2026, 1, 28, 23, 59));
      expect(feb).toBe(100);
    });
  });

  describe('parseLedgerDate', () => {
    it('reads a day-only string as that local calendar day', () => {
      const d = parseLedgerDate('2026-02-01');
      expect([d?.getFullYear(), d?.getMonth(), d?.getDate()]).toEqual([2026, 1, 1]);
    });
    it('keeps a timestamp as the instant it names', () => {
      expect(parseLedgerDate('2026-02-01T00:00:00Z')?.toISOString()).toBe(
        '2026-02-01T00:00:00.000Z',
      );
    });
    it('returns null for empty or impossible dates', () => {
      expect(parseLedgerDate(null)).toBeNull();
      expect(parseLedgerDate('')).toBeNull();
      expect(parseLedgerDate('2026-02-30')).toBeNull();
      expect(parseLedgerDate('not a date')).toBeNull();
    });
  });

  describe('calculateRunway', () => {
    it('calculates months', () => expect(calculateRunway(120000, 10000)).toBe(12));
    it('Infinity if no burn', () => expect(calculateRunway(100000, 0)).toBe(Infinity));
    it('0 if no cash', () => expect(calculateRunway(0, 10000)).toBe(0));
  });

  describe('calculateOverduePledges', () => {
    it('finds overdue', () => {
      const r = calculateOverduePledges(
        [
          { id: '1', expected_date: '2026-01-01', amount: 1000, status: 'pending' },
          { id: '2', expected_date: '2027-01-01', amount: 500, status: 'pending' },
        ],
        new Date('2026-06-01'),
      );
      expect(r.overdueCount).toBe(1);
      expect(r.overdueTotal).toBe(1000);
    });
  });

  describe('calculateSecuredPledges', () => {
    it('separates secured and pending', () => {
      const r = calculateSecuredPledges([
        { amount: 5000, status: 'paid' },
        { amount: 3000, status: 'committed' },
        { amount: 2000, status: 'pledged' },
      ]);
      expect(r.secured).toBe(8000);
      expect(r.pending).toBe(2000);
      expect(r.total).toBe(10000);
    });
  });

  describe('calculateDonationStats', () => {
    it('computes stats', () => {
      const r = calculateDonationStats(
        [
          {
            amount: 100,
            created_at: '2026-02-10',
            status: 'completed',
            is_recurring: false,
            donor_email: 'a@b.com',
          },
          {
            amount: 200,
            created_at: '2026-01-10',
            status: 'completed',
            is_recurring: true,
            donor_email: 'c@d.com',
          },
        ],
        new Date('2026-02-15'),
      );
      expect(r.totalYTD).toBe(300);
      expect(r.totalThisMonth).toBe(100);
      expect(r.donorCount).toBe(2);
    });
    it('handles null', () => expect(calculateDonationStats(null).totalYTD).toBe(0));
  });

  describe('calculateGoalProgress', () => {
    it('aggregates progress', () => {
      const r = calculateGoalProgress([
        { target_amount: 10000, current_amount: 5000 },
        { target_amount: 20000, current_amount: 15000 },
      ]);
      expect(r.totalTarget).toBe(30000);
      expect(r.totalProgress).toBe(20000);
    });
  });

  describe('calculateFundTotals', () => {
    it('sums by type', () => {
      const r = calculateFundTotals([
        { type: 'unrestricted', balance: 50000 },
        { type: 'temporarily', balance: 30000 },
        { type: 'permanently', balance: 10000 },
      ]);
      expect(r.total).toBe(90000);
    });
  });

  describe('calculateGrantStats', () => {
    it('calculates pipeline stats', () => {
      const r = calculateGrantStats([
        { amount_awarded: 5000, amount_requested: 10000, status: 'awarded' },
        { amount_awarded: 0, amount_requested: 20000, status: 'submitted' },
        { amount_awarded: 0, amount_requested: 15000, status: 'rejected' },
      ]);
      expect(r.totalAwarded).toBe(5000);
      expect(r.successRate).toBe(50);
    });

    it('reads an awarded nonprofit_grants row from amount_requested (the table has no amount_awarded)', () => {
      const r = calculateGrantStats([
        { amount_requested: '40000', status: 'awarded' },
        { amount_requested: 200000, status: 'submitted' },
        { amount_requested: 75000, status: 'drafting' },
      ]);
      expect(r.totalAwarded).toBe(40000);
      expect(r.totalPending).toBe(200000);
      expect(r.totalRequested).toBe(315000);
      expect(r.awardedCount).toBe(1);
      expect(r.successRate).toBe(100);
    });

    it('reads application statuses: saved and in_progress are pipeline, in_review is pending', () => {
      const r = calculateGrantStats([
        { amount_requested: 150000, amount_awarded: null, status: 'in_progress' },
        { amount_requested: 60000, amount_awarded: null, status: 'saved' },
        { amount_requested: 30000, amount_awarded: null, status: 'in_review' },
        { amount_requested: 50000, amount_awarded: 45000, status: 'awarded' },
      ]);
      expect(r.pipelineCount).toBe(4);
      expect(r.totalRequested).toBe(290000);
      expect(r.pendingCount).toBe(1);
      expect(r.totalPending).toBe(30000);
      expect(r.totalAwarded).toBe(45000);
    });

    it('does not count amount_requested as awarded for an undecided grant', () => {
      const r = calculateGrantStats([{ amount_requested: 20000, status: 'submitted' }]);
      expect(r.totalAwarded).toBe(0);
      expect(r.totalPending).toBe(20000);
    });
  });

  describe('applicationsNotOnTheBooks', () => {
    const grant = { status: 'awarded', amount_requested: 90000, program_id: 'p1' };
    it('drops an awarded application already recorded as a grant', () => {
      const apps = [
        {
          id: 'a1',
          status: 'awarded',
          amount_awarded: 90000,
          amount_requested: 100000,
          program_id: 'p1',
        },
        { id: 'a2', status: 'in_progress', amount_requested: 90000, program_id: 'p1' },
      ];
      expect(applicationsNotOnTheBooks([grant], apps).map((a) => a.id)).toEqual(['a2']);
    });
    it('pairs each grant with at most one application, and keeps unmatched awards', () => {
      const apps = [
        { id: 'a1', status: 'awarded', amount_awarded: 90000, program_id: 'p1' },
        { id: 'a2', status: 'awarded', amount_awarded: 90000, program_id: 'p1' },
        { id: 'a3', status: 'awarded', amount_awarded: 90000, program_id: 'p2' },
      ];
      expect(applicationsNotOnTheBooks([grant], apps).map((a) => a.id)).toEqual(['a2', 'a3']);
    });
    it('keeps every application when no grant is recorded (every real org today)', () => {
      const apps = [{ id: 'a1', status: 'saved', amount_requested: 0 }];
      expect(applicationsNotOnTheBooks([], apps)).toEqual(apps);
    });
    it('deduplicates unified rows by id across all statuses when grants and applications share a table', () => {
      const unifiedGrants = [
        { id: 'app-1', status: 'awarded', amount_requested: 100000, amount_awarded: 85000 },
        { id: 'app-2', status: 'in_progress', amount_requested: 50000 },
        { id: 'app-3', status: 'saved', amount_requested: 0 },
      ];
      const apps = [
        ...unifiedGrants,
        { id: 'app-4', status: 'researching', amount_requested: 25000 },
      ];
      expect(applicationsNotOnTheBooks(unifiedGrants, apps).map((a) => a.id)).toEqual(['app-4']);
    });
  });

  describe('calculateBudgetVariance', () => {
    it('calculates utilization', () => {
      const r = calculateBudgetVariance(100000, 75000);
      expect(r.utilization).toBe(75);
      expect(r.overBudget).toBe(false);
    });
    it('detects over-budget', () => {
      expect(calculateBudgetVariance(100000, 120000).overBudget).toBe(true);
    });
  });

  describe('calculateRefundAllocation', () => {
    const splits = [
      { nonprofitId: 'np1', amount: 60 },
      { nonprofitId: 'np2', amount: 40 },
    ];
    it('proportional refund', () => {
      const r = calculateRefundAllocation(10, splits);
      expect(r[0].refundAmount).toBe(6);
      expect(r[1].refundAmount).toBe(4);
    });
    it('targeted refund', () => {
      const r = calculateRefundAllocation(20, splits, 'np1');
      expect(r[0].refundAmount).toBe(20);
      expect(r[1].refundAmount).toBe(0);
    });
    it('empty for null splits', () => expect(calculateRefundAllocation(10, null)).toEqual([]));
  });
});
