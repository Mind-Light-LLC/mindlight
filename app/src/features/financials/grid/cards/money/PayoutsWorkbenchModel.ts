/**
 * Pure payout-to-deposit reconciliation model and Side Portal follow-up payload
 * builder for `PayoutsWorkbench`. No em dashes.
 */
import type { PayoutRow } from '../../../utils/payoutsModel';
import {
  asRecord,
  formatUsd,
  type FinanceLiveArtifactPayload,
} from '../../workbench/financeSidePortalBridge';

export interface ConfirmedPayoutTxState {
  match_kind: string | null;
  matched_payout_id: string | null;
  matched_at: string | null;
}

export interface PayoutSummary {
  settledTotal: number;
  pendingTotal: number;
  failedCount: number;
  failedTotal: number;
}

export function statusBadgeLabel(status: string): string {
  if (status === 'paid') return 'Settled';
  if (status === 'failed') return 'Failed';
  if (status === 'in_transit' || status === 'pending') return 'In transit';
  return status;
}

export function summarizePayoutRows(rows: readonly PayoutRow[]): PayoutSummary {
  const settledRows = rows.filter((r) => r.status === 'paid');
  const pendingRows = rows.filter((r) => r.status === 'pending' || r.status === 'in_transit');
  const failedRows = rows.filter((r) => r.status === 'failed');
  return {
    settledTotal: settledRows.reduce((s, r) => s + r.amount, 0),
    pendingTotal: pendingRows.reduce((s, r) => s + r.amount, 0),
    failedCount: failedRows.length,
    failedTotal: failedRows.reduce((s, r) => s + r.amount, 0),
  };
}

export function applyConfirmedPayoutOverlay(
  rawTransactions: readonly unknown[],
  overlay: Readonly<Record<string, ConfirmedPayoutTxState>>,
): Record<string, unknown>[] {
  return rawTransactions.map((tx) => {
    const rec = asRecord(tx);
    const txId = rec.id != null ? String(rec.id) : null;
    const over = txId ? overlay[txId] : undefined;
    return over ? { ...rec, ...over } : rec;
  });
}

export function mapReconciledTxByPayoutId(
  transactions: readonly Record<string, unknown>[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const rec of transactions) {
    if (
      rec.id != null &&
      rec.match_kind === 'stripe_payout' &&
      typeof rec.matched_payout_id === 'string' &&
      rec.matched_payout_id.trim() !== ''
    ) {
      map.set(rec.matched_payout_id, String(rec.id));
    }
  }
  return map;
}

export function findUnmatchedDepositForPayout(
  payout: Pick<PayoutRow, 'amount'>,
  transactions: readonly Record<string, unknown>[],
): Record<string, unknown> | undefined {
  return transactions.find(
    (rec) =>
      rec.id != null &&
      !rec.matched_at &&
      !rec.match_kind &&
      String(rec.transaction_type ?? 'income').toLowerCase() !== 'expense' &&
      Math.abs(Number(rec.amount ?? 0) - payout.amount) < 0.01,
  );
}

export function buildFailedPayoutFollowUpPayload(opts: {
  nonprofitId: string | null;
  linked: boolean;
  payoutsEnabled: boolean | undefined;
  rows: readonly PayoutRow[];
  summary: PayoutSummary;
}): FinanceLiveArtifactPayload {
  const failedRows = opts.rows.filter((r) => r.status === 'failed');
  const payoutsPaused = opts.payoutsEnabled === false;
  const citations: string[] = [
    opts.linked
      ? `Stripe Connect status: ${payoutsPaused ? 'payouts paused' : 'active'}`
      : 'Stripe Connect: not yet linked',
    `Settled payouts on record: ${formatUsd(opts.summary.settledTotal)}`,
    `In-transit payouts: ${formatUsd(opts.summary.pendingTotal)}`,
    failedRows.length > 0
      ? `Failed payouts requiring action: ${failedRows.length} totaling ${formatUsd(opts.summary.failedTotal)} (${failedRows.map((r) => r.id).join(', ')})`
      : 'Failed payouts: 0 currently flagged on recent feed',
  ];

  return {
    id: `finance-payout-followup-${opts.nonprofitId ?? 'org'}`,
    kind: 'donor_brief',
    artifactKind: 'board-memo',
    domainLabel: 'Finances',
    accentHex: '#22c55e',
    eyebrowLabel: 'Processor Payout Follow-Up',
    bodyLabel: 'Failed Payout & Settlement Plan',
    title: 'Processor Payout Follow-Up & Bank Reconciliation Brief',
    subject:
      failedRows.length > 0
        ? `Action required: ${failedRows.length} failed processor payout(s)`
        : 'Processor payout settlement verification summary',
    fallbackBody: [
      'Processor Payout Reconciliation & Follow-Up Brief',
      '',
      `Settled to bank: ${formatUsd(opts.summary.settledTotal)}.`,
      `In transit: ${formatUsd(opts.summary.pendingTotal)}.`,
      failedRows.length > 0
        ? `Failed payouts: ${failedRows.length} totaling ${formatUsd(opts.summary.failedTotal)} (${failedRows.map((r) => `${r.id}: ${formatUsd(r.amount)}`).join(', ')}).`
        : 'No failed payouts are currently reported on the settlement feed.',
      '',
      'Next steps for billing admin:',
      '1. Confirm routing, account number, and verification status in Stripe Connect.',
      '2. Re-trigger held settlements once bank account micro-deposit or KYC check clears.',
    ].join('\n'),
    prompt: `Draft a concise Processor Payout Follow-Up brief for our billing admin grounded strictly in these verified Stripe settlement figures: ${citations.join('; ')}.`,
    citations,
    autoStream: true,
  };
}
