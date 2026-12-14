import { describe, expect, it } from 'vitest';
import {
  applyConfirmedPayoutOverlay,
  buildFailedPayoutFollowUpPayload,
  findUnmatchedDepositForPayout,
  mapReconciledTxByPayoutId,
  statusBadgeLabel,
  summarizePayoutRows,
} from './PayoutsWorkbenchModel';

describe('PayoutsWorkbenchModel', () => {
  it('maps status badges and summarizes settled, pending, and failed payouts', () => {
    expect(statusBadgeLabel('paid')).toBe('Settled');
    expect(statusBadgeLabel('failed')).toBe('Failed');
    expect(statusBadgeLabel('in_transit')).toBe('In transit');
    expect(statusBadgeLabel('canceled')).toBe('canceled');

    const summary = summarizePayoutRows([
      { id: 'po_1', amount: 1200, currency: 'usd', status: 'paid', arrivalDate: '2026-11-01' },
      { id: 'po_2', amount: 300, currency: 'usd', status: 'in_transit', arrivalDate: null },
      { id: 'po_3', amount: 90, currency: 'usd', status: 'failed', arrivalDate: '2026-11-02' },
    ]);
    expect(summary).toEqual({
      settledTotal: 1200,
      pendingTotal: 300,
      failedCount: 1,
      failedTotal: 90,
    });
  });

  it('maps persisted stripe_payout links and finds unmatched deposits while skipping expenses', () => {
    const txs = applyConfirmedPayoutOverlay(
      [
        { id: 'tx-exp', amount: 500, transaction_type: 'expense' },
        { id: 'tx-dep', amount: 500, transaction_type: 'income' },
        {
          id: 'tx-linked',
          amount: 800,
          transaction_type: 'income',
          match_kind: 'stripe_payout',
          matched_payout_id: 'po_800',
          matched_at: '2026-11-03T00:00:00Z',
        },
      ],
      {},
    );
    expect(mapReconciledTxByPayoutId(txs).get('po_800')).toBe('tx-linked');
    expect(findUnmatchedDepositForPayout({ amount: 500 }, txs)?.id).toBe('tx-dep');
    expect(findUnmatchedDepositForPayout({ amount: 800 }, txs)).toBeUndefined();
  });

  it('builds a grounded Failed Payout Follow-Up payload without em dashes', () => {
    const rows = [
      { id: 'po_fail', amount: 250, currency: 'usd', status: 'failed', arrivalDate: '2026-11-05' },
    ];
    const payload = buildFailedPayoutFollowUpPayload({
      nonprofitId: 'org-9',
      linked: true,
      payoutsEnabled: false,
      rows,
      summary: summarizePayoutRows(rows),
    });
    expect(payload.citations).toContain('Stripe Connect status: payouts paused');
    expect(payload.fallbackBody).not.toContain('\u2014');
  });
});
