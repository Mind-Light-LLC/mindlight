import type { DonorDonationRow } from '../types';

/**
 * Pure giving helpers for the donor hub.
 *
 * Status set mirrors the donations_status_check constraint as of migration
 * 20260610120000_donations_status_disputed.sql. Unknown or null statuses fall
 * back to a neutral label and never count toward totals.
 */

const STATUS_LABELS: Record<string, string> = {
  completed: 'Completed',
  pending: 'Pending',
  refunded: 'Refunded',
  partially_refunded: 'Partially refunded',
  disputed: 'Disputed',
  failed: 'Failed',
};

/** Safe fallback label; never invents detail for unknown statuses. */
export const FALLBACK_STATUS_LABEL = 'Recorded';

export function donationStatusLabel(status: string | null): string {
  if (status && Object.prototype.hasOwnProperty.call(STATUS_LABELS, status)) {
    return STATUS_LABELS[status];
  }
  return FALLBACK_STATUS_LABEL;
}

/** Receipts exist for money actually received: completed rows only. */
export function isReceiptEligible(row: Pick<DonorDonationRow, 'status'>): boolean {
  return row.status === 'completed';
}

/** Sum of amounts across completed rows only; non-numeric amounts count as 0. */
export function completedTotal(rows: Array<Pick<DonorDonationRow, 'status' | 'amount'>>): number {
  return rows.reduce((sum, row) => {
    if (row.status !== 'completed') return sum;
    const amount = Number(row.amount);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function formatUsd(amount: number): string {
  return usdFormatter.format(Number.isFinite(amount) ? amount : 0);
}
