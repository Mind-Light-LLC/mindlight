import { useMemo } from 'react';

import {
  classifyDonationChannel,
  incomeChannelLabel,
  type IncomeDonationLike,
} from '../../tabs/income/income-channels/incomeChannelModel';
import {
  buildMoneyFlow,
  type FunctionKey,
  type MoneyFlowInflow,
  type MoneyFlowModel,
  type MoneyFlowOutflow,
  type RestrictionKey,
} from '../../utils/moneyFlowModel';

/**
 * Adapts what the Finance workspace already holds into the money flow model.
 *
 * Every mapping below is a ROW FACT or an explicit `unknown`. Nothing here
 * infers a restriction it cannot read, because the whole value of the middle
 * column is that it reports what the organisation is actually allowed to do.
 *
 * The two places the truth runs out, and what happens there:
 *
 *   A gift with no `fund_id`. `donations` has no restriction column; the class
 *   lives on `nonprofit_funds` and is reached through `fund_id`. No fund means
 *   nobody recorded the permission, so it lands in `unknown` and says so.
 *
 *   An expense with no `function_type`. It is real spending nobody has coded
 *   yet, so it lands in `unclassified` on the right, which is exactly the
 *   backlog the Spending inbox exists to clear.
 */

/** Rows carry more than the classifier needs; this is the part we read. */
export interface MoneyFlowDonationRow extends IncomeDonationLike {
  fund_id?: string | null;
}

export interface MoneyFlowTransactionRow {
  amount?: number | string | null;
  transaction_type?: string | null;
  fund_type?: string | null;
  function_type?: string | null;
}

export interface MoneyFlowFundRow {
  id?: string | null;
  /** `nonprofit_funds` names the class here. */
  fund_type?: string | null;
  restriction_type?: string | null;
}

export interface UseMoneyFlowInput {
  donations?: readonly MoneyFlowDonationRow[];
  transactions?: readonly MoneyFlowTransactionRow[];
  funds?: readonly MoneyFlowFundRow[];
  balancesKnown: boolean;
  readFailed?: boolean;
}

const toNumber = (v: unknown): number => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Map a stored class string onto a restriction band.
 *
 * Both `temporarily_restricted` and `permanently_restricted` are donor
 * restrictions and stack together: the diagram answers "may we spend it on
 * anything", and the answer is no for both. The endowment split belongs on the
 * Funds workplace, which has room to make it.
 */
export function toRestriction(raw: string | null | undefined): RestrictionKey {
  const v = (raw ?? '').trim().toLowerCase();
  if (!v) return 'unknown';
  if (v.includes('board') || v.includes('designated')) return 'board_designated';
  if (v.includes('restricted')) return v.includes('unrestricted') ? 'unrestricted' : 'restricted';
  if (v === 'unrestricted' || v === 'none' || v === 'general') return 'unrestricted';
  return 'unknown';
}

export function toFunction(raw: string | null | undefined): FunctionKey {
  const v = (raw ?? '').trim().toLowerCase();
  if (v.startsWith('program')) return 'program';
  if (v.startsWith('management') || v === 'admin' || v === 'general') return 'management';
  if (v.startsWith('fundrais') || v === 'development') return 'fundraising';
  return 'unclassified';
}

export function useMoneyFlow(input: UseMoneyFlowInput): MoneyFlowModel {
  const { donations, transactions, funds, balancesKnown, readFailed } = input;

  const fundRestriction = useMemo(() => {
    const map = new Map<string, RestrictionKey>();
    for (const fund of funds ?? []) {
      if (!fund?.id) continue;
      map.set(fund.id, toRestriction(fund.restriction_type ?? fund.fund_type));
    }
    return map;
  }, [funds]);

  const inflows = useMemo<MoneyFlowInflow[]>(() => {
    const rows: MoneyFlowInflow[] = [];
    for (const row of donations ?? []) {
      if (!row || row.is_agency_transaction) continue; // Money held for a third party is not revenue.
      const amountUsd = toNumber(row.amount);
      if (amountUsd <= 0) continue;
      const channelKey = classifyDonationChannel(row);
      rows.push({
        channelKey,
        channelLabel: incomeChannelLabel(channelKey),
        restriction: row.fund_id ? (fundRestriction.get(row.fund_id) ?? 'unknown') : 'unknown',
        amountUsd,
      });
    }
    return rows;
  }, [donations, fundRestriction]);

  const outflows = useMemo<MoneyFlowOutflow[]>(() => {
    const rows: MoneyFlowOutflow[] = [];
    for (const row of transactions ?? []) {
      if (!row || row.transaction_type !== 'expense') continue;
      const amountUsd = Math.abs(toNumber(row.amount));
      if (amountUsd <= 0) continue;
      rows.push({
        restriction: toRestriction(row.fund_type),
        fn: toFunction(row.function_type),
        amountUsd,
      });
    }
    return rows;
  }, [transactions]);

  return useMemo(
    () => buildMoneyFlow({ inflows, outflows, balancesKnown, readFailed }),
    [inflows, outflows, balancesKnown, readFailed],
  );
}
