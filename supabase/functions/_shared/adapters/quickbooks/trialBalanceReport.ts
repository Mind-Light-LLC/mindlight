/**
 * One period's TrialBalance report as Intuit answers it, and the mapping
 * contract its sync run records. Moved out of
 * `QuickBooksAdapter.syncTrialBalancePeriod`, whose injected `fetchReport` this
 * read is; it needs no adapter state.
 */
import { fetchNoRedirect } from '../../ssrfGuard.ts';
import type { TrialBalancePeriod } from './trialBalanceSync.ts';

/** The source-run mapping contract a trial balance sync records. */
export const TRIAL_BALANCE_MAPPING = {
  mapping_version: 'trial-balance-v1',
  source_fields: ['Header.StartPeriod', 'Header.EndPeriod', 'Rows.Row.ColData'],
  mapped_fields: ['period_start', 'period_end', 'account_external_id', 'debit', 'credit'],
};

/** The raw report for one period. A non-2xx answer throws with its status. */
export async function readQuickBooksTrialBalance(
  input: { baseUrl: string; realmId: string; accessToken: string },
  p: TrialBalancePeriod,
): Promise<unknown> {
  const { baseUrl, realmId, accessToken } = input;
  const url =
    `${baseUrl}/v3/company/${realmId}/reports/TrialBalance` +
    `?start_date=${encodeURIComponent(p.start)}&end_date=${encodeURIComponent(p.end)}`;
  const resp = await fetchNoRedirect(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error(`QuickBooks TrialBalance report failed: ${resp.status} ${resp.statusText}`);
  }
  return await resp.json();
}
