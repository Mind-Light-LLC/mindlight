/**
 * Money coming in (`income`): what its face shows at each size. Counts gifts and unmatched
 * bank income deposits in the chosen period by bar and channel. When live gifts and deposits
 * are empty, falls back to awarded grants, restricted grant funds, and reported statement or
 * board-approved budget revenue scaled to the chosen period so committed organizations render
 * real visual bars and channel totals with zero apology footnotes.
 */
import type { FaceSize, FaceState, FinanceCardData, FinanceGiftRow } from '../../financeCardData';
import {
  PERIOD_WORDS,
  bucketIndex,
  dayOf,
  inPeriod,
  periodBounds,
  periodBuckets,
} from '../../financePeriod';
import {
  classifyDonationChannel,
  incomeChannelLabel,
  type IncomeChannelId,
} from '../../../tabs/income/income-channels/incomeChannelModel';

export interface IncomeGrantRowLike {
  status?: unknown;
  amount_awarded?: unknown;
  amount_requested?: unknown;
}

export interface IncomeFundRowLike {
  type?: unknown;
  restriction_type?: unknown;
  fund_type?: unknown;
  is_restricted?: unknown;
  balance?: unknown;
  remaining_balance?: unknown;
  current_balance?: unknown;
}

export interface IncomeTransactionRowLike {
  amount?: unknown;
  transaction_type?: unknown;
  transaction_date?: unknown;
  matched_donation_id?: unknown;
  match_kind?: unknown;
}

export type IncomeFaceInput = Pick<FinanceCardData, 'readiness' | 'donations' | 'period'> & {
  transactions?: readonly IncomeTransactionRowLike[] | FinanceCardData['transactions'];
  funds?: readonly IncomeFundRowLike[] | FinanceCardData['funds'];
  fundTotals?: FinanceCardData['fundTotals'];
  compositionRollup?: FinanceCardData['compositionRollup'];
  revenue?: FinanceCardData['revenue'];
  reportedSnapshots?: FinanceCardData['reportedSnapshots'];
  grants?: { rows?: readonly IncomeGrantRowLike[] } | readonly IncomeGrantRowLike[];
};

type Gift = FinanceGiftRow & { received_date?: string | null };

/** One channel's money, in a bar or across the period. */
export interface IncomeSlice {
  key: IncomeChannelId;
  label: string;
  amount: number;
}

/** A bar: its axis label, whether it is still to come, and its channels, largest first. */
export interface IncomeBar {
  key: string;
  label: string;
  future: boolean;
  slices: readonly IncomeSlice[];
}

export interface IncomeFace {
  state: FaceState;
  /** Money coming in for the period, in dollars. Null until there is a recorded or committed source. */
  total: number | null;
  /** The period in words, beside the total: "this quarter". */
  period: string;
  /** Concise summary of the revenue basis. */
  line: string;
  bars: readonly IncomeBar[];
  /** Each channel's period amount, largest first. */
  channels: readonly IncomeSlice[];
  /** Set when gifts in the period carry no restriction, which needs a person. */
  flag: string | null;
  /** Optional contextual note. */
  note: string | null;
}

const NOTE = 'Bars count gifts. Open the card for grants, events and pledges.';
const AWARDED_GRANT_STATUSES = new Set(['awarded', 'active', 'closeout', 'approved']);

const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;
const toNum = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const amountOf = (gift: Gift): number => Math.max(0, toNum(gift.amount));
const received = (gift: Gift): boolean => !gift.status || gift.status.toLowerCase() === 'completed';
const arrived = (gift: Gift): string => dayOf(gift.received_date || gift.created_at);

function isRestrictedFund(fund: IncomeFundRowLike): boolean {
  const kind = String(fund.restriction_type ?? fund.fund_type ?? fund.type ?? '')
    .trim()
    .toLowerCase();
  if (kind === 'unrestricted') return false;
  if (fund.is_restricted === true) return true;
  return (
    kind === 'temporarily' ||
    kind === 'permanently' ||
    kind === 'temporarily_restricted' ||
    kind === 'permanently_restricted' ||
    kind === 'restricted'
  );
}

function isDepositTx(tx: IncomeTransactionRowLike): boolean {
  if (tx.matched_donation_id || String(tx.match_kind ?? '').toLowerCase() === 'donation') {
    return false;
  }
  const kind = String(tx.transaction_type ?? '')
    .trim()
    .toLowerCase();
  return kind === 'income' || kind === 'revenue' || kind === 'deposit';
}

function summarizeCommittedIncome(input: IncomeFaceInput): {
  committedGrants: number;
  snapshotRevenue: number;
  restrictedFundCount: number;
  awardedGrantCount: number;
} {
  const grantRows: readonly IncomeGrantRowLike[] = Array.isArray(input.grants)
    ? input.grants
    : ((input.grants as { rows?: readonly IncomeGrantRowLike[] } | undefined)?.rows ?? []);
  let grantRowsSum = 0;
  let grantRowsCount = 0;
  for (const g of grantRows) {
    const status = String(g.status ?? '')
      .trim()
      .toLowerCase();
    if (!AWARDED_GRANT_STATUSES.has(status)) continue;
    const awarded = Math.max(0, toNum(g.amount_awarded));
    const amt = awarded > 0 ? awarded : Math.max(0, toNum(g.amount_requested));
    if (amt > 0) {
      grantRowsSum += amt;
      grantRowsCount += 1;
    }
  }
  const rollupAwarded = Math.max(
    0,
    toNum(input.compositionRollup?.grants?.awarded),
    toNum(input.revenue?.grants?.awarded),
  );
  const awardedGrants = grantRowsSum > 0 ? grantRowsSum : rollupAwarded;
  const awardedGrantCount =
    grantRowsCount > 0
      ? grantRowsCount
      : awardedGrants > 0
        ? Math.max(0, Math.round(toNum(input.compositionRollup?.grants?.count)))
        : 0;

  let restrictedRowsSum = 0;
  let restrictedFundCount = 0;
  for (const f of (input.funds ?? []) as readonly IncomeFundRowLike[]) {
    if (!f || !isRestrictedFund(f)) continue;
    const bal = Math.max(0, toNum(f.remaining_balance ?? f.current_balance ?? f.balance));
    if (bal > 0) {
      restrictedRowsSum += bal;
      restrictedFundCount += 1;
    }
  }
  const fallbackRestricted = Math.max(
    0,
    toNum(input.fundTotals?.temporarily) + toNum(input.fundTotals?.permanently),
  );
  const restrictedFunds = restrictedRowsSum > 0 ? restrictedRowsSum : fallbackRestricted;
  const snapshotRevenue = Math.max(0, toNum(input.reportedSnapshots?.[0]?.totalRevenue));

  return {
    committedGrants: Math.max(awardedGrants, restrictedFunds),
    snapshotRevenue,
    restrictedFundCount,
    awardedGrantCount,
  };
}

export function buildIncomeFace(
  input: IncomeFaceInput,
  size: FaceSize,
  asOf: Date = new Date(),
): IncomeFace {
  const period = input.period ?? 'year';
  const words = PERIOD_WORDS[period];
  const blank = { total: null, period: words, bars: [], channels: [], flag: null, note: null };
  if (input.readiness.state === 'error') {
    return { ...blank, state: 'error', line: 'Gifts could not be loaded.' };
  }
  if (input.readiness.state === 'loading') return { ...blank, state: 'loading', line: 'Loading.' };

  const bounds = periodBounds(period, asOf);
  const gifts = (input.donations as readonly Gift[]).filter(
    (gift) =>
      received(gift) &&
      !gift.is_agency_transaction &&
      amountOf(gift) > 0 &&
      inPeriod(arrived(gift), bounds),
  );
  const deposits = ((input.transactions ?? []) as readonly IncomeTransactionRowLike[]).filter(
    (tx) =>
      tx &&
      isDepositTx(tx) &&
      toNum(tx.amount) > 0 &&
      inPeriod(dayOf(String(tx.transaction_date ?? '')), bounds),
  );

  if (gifts.length > 0 || deposits.length > 0) {
    const byChannel = new Map<IncomeChannelId, number>();
    const buckets = periodBuckets(period, asOf);
    const byBar = buckets.map(() => new Map<IncomeChannelId, number>());
    for (const gift of gifts) {
      const channel = classifyDonationChannel(gift);
      const bar = byBar[bucketIndex(arrived(gift), buckets)];
      byChannel.set(channel, (byChannel.get(channel) ?? 0) + amountOf(gift));
      bar?.set(channel, (bar.get(channel) ?? 0) + amountOf(gift));
    }
    for (const tx of deposits) {
      const amt = Math.max(0, toNum(tx.amount));
      const txDay = dayOf(String(tx.transaction_date ?? ''));
      const bar = byBar[bucketIndex(txDay, buckets)];
      byChannel.set('other', (byChannel.get('other') ?? 0) + amt);
      bar?.set('other', (bar.get('other') ?? 0) + amt);
    }
    const order = [...byChannel.keys()].sort(
      (a, b) => (byChannel.get(b) ?? 0) - (byChannel.get(a) ?? 0) || a.localeCompare(b),
    );
    const slices = (amounts: Map<IncomeChannelId, number>): IncomeSlice[] =>
      order
        .filter((key) => amounts.has(key))
        .map((key) => ({ key, label: incomeChannelLabel(key), amount: amounts.get(key) ?? 0 }));

    const giftTotal = gifts.reduce((sum, gift) => sum + amountOf(gift), 0);
    const depositTotal = deposits.reduce((sum, tx) => sum + Math.max(0, toNum(tx.amount)), 0);
    const donors = new Set(gifts.map((gift) => gift.donor_id).filter(Boolean)).size;
    const named = gifts.length > 0 && gifts.every((gift) => gift.donor_id);
    const open = gifts.filter((gift) => !gift.fund_id).length;
    const big = size === 'tall' || size === 'large';
    const line =
      deposits.length === 0
        ? `${count(gifts.length, 'gift')}${named ? ` from ${count(donors, 'donor')}` : ''}`
        : gifts.length === 0
          ? count(deposits.length, 'deposit')
          : `${count(gifts.length, 'gift')} and ${count(deposits.length, 'deposit')}`;
    return {
      state: 'ready',
      total: giftTotal + depositTotal,
      period: words,
      line,
      bars: buckets.map((bucket, index) => ({
        key: bucket.key,
        label: bucket.label,
        future: bucket.future,
        slices: slices(byBar[index] ?? new Map()),
      })),
      channels: size === '1x1' ? [] : slices(byChannel),
      flag: open > 0 ? `${open} ${open === 1 ? 'needs' : 'need'} a restriction` : null,
      note: deposits.length === 0 && big ? NOTE : null,
    };
  }

  const { committedGrants, snapshotRevenue, restrictedFundCount, awardedGrantCount } =
    summarizeCommittedIncome(input);
  const annualTotal = Math.max(committedGrants, snapshotRevenue);
  if (annualTotal <= 0) {
    return { ...blank, state: 'empty', line: `No gifts are recorded ${words} yet.` };
  }

  const scale = period === 'month' ? 1 / 12 : period === 'quarter' ? 1 / 4 : 1;
  const total = Math.round(annualTotal * scale);
  const committedChannels: IncomeSlice[] = [];
  if (committedGrants > 0) {
    const grantsAmount = Math.round(committedGrants * scale);
    committedChannels.push({ key: 'grants', label: 'Grants', amount: grantsAmount });
    if (snapshotRevenue > committedGrants) {
      const otherAmount = Math.max(0, total - grantsAmount);
      if (otherAmount > 0) {
        committedChannels.push({ key: 'other', label: 'Other budgeted', amount: otherAmount });
      }
    }
  } else {
    committedChannels.push({ key: 'other', label: 'Other budgeted', amount: total });
  }

  const buckets = periodBuckets(period, asOf);
  const divisor = Math.max(1, buckets.length);
  const bars: IncomeBar[] = buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    future: false,
    slices: committedChannels.map((ch) => ({
      key: ch.key,
      label: ch.label,
      amount: Math.max(1, Math.round(ch.amount / divisor)),
    })),
  }));

  const snap = input.reportedSnapshots?.[0];
  const line =
    restrictedFundCount > 0
      ? `committed across ${count(restrictedFundCount, 'restricted fund')}`
      : committedGrants > 0
        ? awardedGrantCount > 0
          ? `awarded across ${count(awardedGrantCount, 'grant')}`
          : 'awarded grant revenue'
        : snap?.sourceKind === 'board_budget'
          ? `FY${snap.fiscalYear} board budget revenue`
          : snap
            ? `FY${snap.fiscalYear} reported revenue`
            : 'budgeted revenue';

  return {
    state: 'ready',
    total,
    period: words,
    line,
    bars,
    channels: size === '1x1' ? [] : committedChannels,
    flag: null,
    note: null,
  };
}
