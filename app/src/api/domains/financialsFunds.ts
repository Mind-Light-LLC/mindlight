import api from '@api/client';
import { financeCloseItemsApi } from './financeCloseItems';

export interface NamedFundBalanceRow {
  fund_id: string;
  nonprofit_id: string;
  fund_name: string;
  fund_type: string;
  status: string;
  expires_at: string | null;
  starting_balance: number;
  donation_inflows: number;
  ledger_inflows: number;
  tagged_expenses: number;
  released_amount: number;
  opening_balance: number;
  spent_to_date: number;
  remaining_balance: number;
}

interface FundReadChain {
  select: (columns: string) => FundReadChain;
  eq: (column: string, value: string) => FundReadChain;
  is: (column: string, value: null) => FundReadChain;
  order: (column: string, options: { ascending: boolean }) => FundReadChain;
}

/**
 * The Funds side of `financialsApi`: the named register (`nonprofit_funds`),
 * the restriction-class totals the ledger carries, and the recorded releases
 * from restriction. Spread into `financialsApi`, so every caller keeps the
 * one door; split out when the third template (restricted funds, T402)
 * needed the release reader and `financials.ts` had no room under the cap.
 */
export const financialsFundsApi = {
  listFunds: (nonprofitId: string) =>
    api.query('nonprofit_funds', (q: unknown) =>
      (q as FundReadChain)
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false }),
    ),

  /**
   * Restriction-class totals from the ledger (`fund_type` on financial_transactions).
   * Distinct from the named fund register in `nonprofit_funds` / `v_fund_balances`.
   */
  listFundClassBalances: (nonprofitId: string) =>
    api.query('v_fund_class_balances', (q: unknown) =>
      (q as FundReadChain)
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .order('fund_class', { ascending: true }),
    ),

  /**
   * Ledger-summed named fund balances from `v_named_fund_balances` (starting
   * balance + completed non-agency donations + unmatched ledger inflows minus
   * tagged expenses and recorded net asset releases).
   */
  listNamedFundBalances: (nonprofitId: string) =>
    api.rpc('list_named_fund_balances', { p_nonprofit_id: nonprofitId }) as Promise<{
      data: NamedFundBalanceRow[] | null;
      error: unknown;
    }>,

  createFund: (data: Record<string, unknown>) => api.create('nonprofit_funds', data),

  updateFund: (fundId: string, nonprofitId: string, patch: Record<string, unknown>) =>
    api.updateWhere('nonprofit_funds', { id: fundId, nonprofit_id: nonprofitId }, patch),

  /**
   * Recorded releases from restriction (ASC 958), newest first. The select
   * policy is capability-gated: a member without `feature:financial_command_center`
   * who is not a founder, executive director, owner or admin reads no rows and
   * no error, so a reader must say "none readable", never "none".
   */
  listNetAssetReleases: (nonprofitId: string) =>
    api.query('net_asset_releases', (q: unknown) =>
      (q as FundReadChain)
        .select('id, fund_id, amount, released_on, satisfied_by, note, deleted_at')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('released_on', { ascending: false }),
    ),

  ...financeCloseItemsApi,
};
