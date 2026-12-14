import type { DonorDonationRow } from '../types';

/**
 * Pure metric helpers for the donor Home page. Same discipline as
 * `completedTotal` in lib/giving.ts: completed rows only, non-numeric
 * amounts count as 0, no fabricated values.
 */

/** Sum of completed gifts whose created_at falls in `now`'s UTC year. */
export function givenThisYear(
  rows: Array<Pick<DonorDonationRow, 'status' | 'amount' | 'created_at'>>,
  now: Date = new Date(),
): number {
  const year = now.getUTCFullYear();
  return rows.reduce((sum, row) => {
    if (row.status !== 'completed' || !row.created_at) return sum;
    if (new Date(row.created_at).getUTCFullYear() !== year) return sum;
    const amount = Number(row.amount);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

/** Distinct organizations with at least one completed gift, all time. */
export function organizationsSupported(
  rows: Array<Pick<DonorDonationRow, 'status' | 'nonprofit_id'>>,
): number {
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.status === 'completed' && row.nonprofit_id) ids.add(row.nonprofit_id);
  }
  return ids.size;
}

/** Distinct organizations with a completed donation flagged is_recurring. */
export function recurringGiftOrgs(
  rows: Array<Pick<DonorDonationRow, 'status' | 'nonprofit_id' | 'is_recurring'>>,
): number {
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.status === 'completed' && row.is_recurring === true && row.nonprofit_id) {
      ids.add(row.nonprofit_id);
    }
  }
  return ids.size;
}
