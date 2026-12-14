/**
 * Where an organization's money comes in from, as a pure rollup.
 *
 * Money In used to render NOTHING until a `donations` row existed, so an
 * organization funded by DAF checks, a stock transfer, contributed food or a
 * foundation grant saw an empty tab and was told "No donations yet" — a claim
 * about them that was false. This model is the tab's spine instead: every
 * inflow the system can actually hold, present in both states, with an amount
 * where there is one and an honest blank where there is not.
 *
 * Two rules the whole file is built around:
 *
 * 1. `amount: null` means NOTHING IS RECORDED. It is never 0, because a
 *    measured zero and an empty channel are different facts and $0 reads as
 *    the first one.
 * 2. Agency transactions are excluded. Money held FOR a third party is not
 *    revenue (see 20260805170204_finance_spine_noncash_netassets.sql, which
 *    added `is_agency_transaction` for exactly this), and counting it
 *    overstates the organization.
 *
 * No React, no clock, no network.
 */

export type IncomeChannelId =
  | 'online'
  | 'platform'
  | 'grants'
  | 'daf'
  | 'securities'
  | 'in_kind'
  | 'pledged'
  | 'events'
  | 'mail'
  | 'other';

/**
 * `recorded` means money has landed in this channel. `connected` means the
 * rail is live and has simply not carried anything yet, which is a different
 * sentence from `available`, where nothing is set up at all.
 */
export type IncomeChannelState = 'recorded' | 'connected' | 'available';

export interface IncomeChannel {
  id: IncomeChannelId;
  label: string;
  /** One plain line naming what this channel is, for a reader who is not an accountant. */
  blurb: string;
  /** Completed money in this channel, or null when nothing is recorded. Never 0. */
  amount: number | null;
  /** Completed records behind `amount`. */
  count: number;
  /** Money in flight (pending gifts, submitted grants, open pledge balance), or null. */
  pendingAmount: number | null;
  /** True when this channel measures a PROMISE rather than money received. */
  isPromised: boolean;
  state: IncomeChannelState;
}

export interface IncomeDonationLike {
  amount?: number | string | null;
  status?: string | null;
  source?: string | null;
  integration_source?: string | null;
  payment_method?: string | null;
  is_noncash?: boolean | null;
  noncash_category?: string | null;
  is_agency_transaction?: boolean | null;
  event_id?: string | null;
  check_number?: string | null;
  stripe_payment_intent_id?: string | null;
  salesforce_opportunity_id?: string | null;
  lgl_gift_id?: string | null;
  crm_contact_id?: string | null;
}

export interface IncomeGrantLike {
  status?: string | null;
  amount_awarded?: number | string | null;
  amount_requested?: number | string | null;
}

export interface IncomePledgeLike {
  status?: string | null;
  total_amount?: number | string | null;
  received_amount?: number | string | null;
  balance_amount?: number | string | null;
}

/**
 * `public.event_revenue` names its money column `revenue` (integer, NOT NULL),
 * introspected live 2026-08-25. It has no `amount` and no `net_amount`. This
 * shape was first written from those two guessed names, which every fixture
 * then repeated, so twelve green tests agreed the events channel worked while
 * the live read would have summed `undefined` and reported the channel empty
 * forever. Do not add a fallback name here without introspecting it.
 */
export interface IncomeEventRevenueLike {
  revenue?: number | string | null;
}

export interface IncomeInventoryLike {
  total_value?: number | string | null;
}

/** The grants half of `FinancialCompositionRollup`, which the tab already holds. */
export interface IncomeGrantTotals {
  awarded?: number | null;
  pending?: number | null;
  count?: number | null;
}

export interface BuildIncomeChannelsInput {
  donations?: IncomeDonationLike[];
  grants?: IncomeGrantLike[];
  /** Preferred over `grants` when present, so the tab makes one grants read, not two. */
  grantTotals?: IncomeGrantTotals | null;
  pledges?: IncomePledgeLike[];
  eventRevenue?: IncomeEventRevenueLike[];
  contributedInventory?: IncomeInventoryLike[];
  /** Stripe Connect is live for this org, so the online rail exists even at zero. */
  onlineConnected?: boolean;
  /** A donor platform / CRM connector row is live for this org. */
  platformConnected?: boolean;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '0'));
  return Number.isFinite(n) ? n : 0;
};

/**
 * A donation with no status is treated as completed, matching
 * `aggregateFinancialComposition`. Changing that here would make the two
 * rollups on this one tab disagree about the same rows.
 */
const isCompleted = (row: IncomeDonationLike): boolean =>
  !row.status || String(row.status).toLowerCase() === 'completed';

const isPending = (row: IncomeDonationLike): boolean =>
  String(row.status ?? '').toLowerCase() === 'pending';

/**
 * Sponsors, not payment rails: a DAF gift arrives as an ordinary check or ACH,
 * so the only thing that distinguishes it is who sent it. `manual_entry` writes
 * `source: 'daf'` directly, which is why the bare token is matched first.
 */
const DAF_PATTERN =
  /(^|[^a-z])daf([^a-z]|$)|donor[_\s-]?advised|fidelity charitable|schwab charitable|vanguard charitable|national philanthropic|charitable gift fund/;

const PLATFORM_PATTERN =
  /salesforce|little[_\s-]?green|\blgl\b|bloomerang|donorperfect|kindful|\bneon|blackbaud|raiser|hubspot|keela|givebutter|classy|donorbox|network for good|virtuous|wild apricot|\bcsv\b|import|\bcrm\b/;

/**
 * The CRMs record in-kind as a TENDER rather than as a flag, so a synced gift
 * arrives with `payment_method: 'In-Kind'` and `is_noncash` still false (see
 * the Neon case in `canonical-crm-profiles.test.ts`). Tested before the
 * platform patterns for the same reason `is_noncash` is tested first: what a
 * gift IS outranks which system it came through.
 *
 * `kindful` is a donor platform, not a tender, and the separator here is what
 * keeps the two apart.
 */
const IN_KIND_TENDER_PATTERN = /\bin[\s_-]?kind\b|gift[\s_-]?in[\s_-]?kind|\bgik\b/;

const ONLINE_PATTERN = /stripe|mindlight|platform|donate|checkout|paypal|venmo/;

/**
 * Tender, not a system of record, which is why this is tested LAST. A check
 * synced from a CRM belongs to the platform that holds the donor's history;
 * only a check with no system behind it is its own channel.
 */
const MAIL_PATTERN = /\bmail\b|check|cheque|\bcash\b|money order|\bach\b|\bwire\b|bank transfer/;

/**
 * Which channel one donation row belongs to.
 *
 * Order matters and is not arbitrary. Non-cash is decided FIRST because a
 * contributed-stock gift booked through a CRM is still a securities gift, and
 * `noncash_category` is the accounting-correct home for that distinction
 * (ASU 2020-07 requires contributed nonfinancial assets be disaggregated by
 * category). Reading the source first would file it as "donor platform" and
 * the disclosure would be lost.
 */
export const classifyDonationChannel = (row: IncomeDonationLike): IncomeChannelId => {
  if (row.is_noncash) {
    return String(row.noncash_category ?? '') === 'securities' ? 'securities' : 'in_kind';
  }

  const tag = `${row.source ?? ''} ${row.integration_source ?? ''} ${row.payment_method ?? ''}`
    .toLowerCase()
    .trim();

  if (IN_KIND_TENDER_PATTERN.test(tag)) return 'in_kind';
  if (DAF_PATTERN.test(tag)) return 'daf';
  if (row.event_id) return 'events';
  if (PLATFORM_PATTERN.test(tag)) return 'platform';
  if (ONLINE_PATTERN.test(tag)) return 'online';
  if (row.stripe_payment_intent_id) return 'online';
  if (row.salesforce_opportunity_id || row.lgl_gift_id || row.crm_contact_id) return 'platform';
  if (MAIL_PATTERN.test(tag) || row.check_number) return 'mail';
  return 'other';
};

interface Bucket {
  amount: number;
  count: number;
  pending: number;
}

const emptyBucket = (): Bucket => ({ amount: 0, count: 0, pending: 0 });

/** `amount: null` when nothing landed, so an empty channel never renders as $0. */
const settle = (
  base: Omit<IncomeChannel, 'amount' | 'count' | 'pendingAmount' | 'state'>,
  bucket: Bucket,
  railLive: boolean,
): IncomeChannel => {
  const recorded = bucket.count > 0 || bucket.amount > 0;
  return {
    ...base,
    amount: recorded ? bucket.amount : null,
    count: bucket.count,
    pendingAmount: bucket.pending > 0 ? bucket.pending : null,
    state: recorded ? 'recorded' : railLive ? 'connected' : 'available',
  };
};

const CHANNEL_COPY: Record<
  IncomeChannelId,
  { label: string; blurb: string; isPromised?: boolean }
> = {
  online: {
    label: 'Online giving',
    blurb: 'Gifts made on your own donation page, settled through Stripe.',
  },
  platform: {
    label: 'Donor platform and CRM',
    blurb: 'Gifts synced or imported from the system your donor records live in.',
  },
  grants: {
    label: 'Grants',
    blurb: 'Foundation, corporate and government awards, from submitted to paid.',
  },
  daf: {
    label: 'Donor-advised funds',
    blurb: 'Grants recommended to you from a sponsor like Fidelity or Schwab Charitable.',
  },
  securities: {
    label: 'Stock and securities',
    blurb: 'Appreciated shares transferred to you, valued on the date received.',
  },
  in_kind: {
    label: 'In-kind goods and services',
    blurb: 'Donated food, supplies, equipment, professional services or use of space.',
  },
  pledged: {
    label: 'Pledged and planned giving',
    blurb: 'Promises of future money: multi-year pledges and legacy commitments.',
    isPromised: true,
  },
  events: {
    label: 'Events',
    blurb: 'Tickets, tables, sponsorships and auction proceeds from what you host.',
  },
  mail: {
    label: 'Checks and cash',
    blurb: 'Gifts mailed or handed to you, with the check number kept on the record.',
  },
  other: {
    label: 'Recorded by hand',
    blurb: 'Money entered directly that does not belong to any channel above.',
  },
};

/**
 * The display label for a channel, from the one place the copy lives.
 * Exported so the Overview money flow names its source bands identically to
 * the Money In board rather than keeping a second copy of the same ten words.
 */
export const incomeChannelLabel = (id: IncomeChannelId): string => CHANNEL_COPY[id].label;

/**
 * The board, in display order. `other` is deliberately last and is dropped by
 * the caller when it is empty: a permanently blank "uncategorized" card is a
 * to-do list, not an answer.
 */
export const buildIncomeChannels = (input: BuildIncomeChannelsInput): IncomeChannel[] => {
  const buckets = new Map<IncomeChannelId, Bucket>();
  const bucketFor = (id: IncomeChannelId): Bucket => {
    const existing = buckets.get(id);
    if (existing) return existing;
    const created = emptyBucket();
    buckets.set(id, created);
    return created;
  };

  for (const row of input.donations ?? []) {
    if (row.is_agency_transaction) continue;
    const bucket = bucketFor(classifyDonationChannel(row));
    if (isCompleted(row)) {
      bucket.amount += num(row.amount);
      bucket.count += 1;
    } else if (isPending(row)) {
      bucket.pending += num(row.amount);
    }
  }

  // Grants: awarded money is received-or-committed, everything still open is
  // pending. `amount_requested` is what the org ASKED for and is never counted
  // as money.
  const grantBucket = bucketFor('grants');
  if (input.grantTotals) {
    const awarded = num(input.grantTotals.awarded);
    grantBucket.amount += awarded;
    grantBucket.pending += num(input.grantTotals.pending);
    // `count` on the rollup counts EVERY tracked grant, awarded or not. Copying
    // it straight across would mark the channel as recorded for an org with
    // three grants in review and none awarded, which paints $0 as a measured
    // figure when the real answer is "nothing yet, and $75,000 in flight".
    if (awarded > 0) grantBucket.count += Math.max(1, num(input.grantTotals.count));
  }
  for (const grant of input.grantTotals ? [] : (input.grants ?? [])) {
    const status = String(grant.status ?? '').toLowerCase();
    const awarded = num(grant.amount_awarded);
    if (status === 'awarded' || status === 'approved' || status === 'active' || awarded > 0) {
      grantBucket.amount += awarded;
      if (awarded > 0) grantBucket.count += 1;
    } else if (status === 'submitted' || status === 'pending' || status === 'in_review') {
      grantBucket.pending += num(grant.amount_requested);
    }
  }

  // Event revenue is booked separately from gifts made at an event, so both
  // land in the same bucket rather than one shadowing the other.
  const eventBucket = bucketFor('events');
  for (const row of input.eventRevenue ?? []) {
    const value = num(row.revenue);
    if (value === 0) continue;
    eventBucket.amount += value;
    eventBucket.count += 1;
  }

  // Contributed inventory is a balance-sheet asset rather than a gift, so its
  // value is shown beside in-kind gifts without being added to them.
  const inventoryHeld = (input.contributedInventory ?? []).reduce(
    (sum, row) => sum + num(row.total_value),
    0,
  );

  // A pledge is a PROMISE. `received_amount` has already been booked as a gift
  // somewhere above, so counting it here would double it; only the outstanding
  // balance belongs to this channel, and it belongs there as pending.
  const pledgeBucket = bucketFor('pledged');
  for (const pledge of input.pledges ?? []) {
    if (String(pledge.status ?? '').toLowerCase() === 'cancelled') continue;
    const balance = num(
      pledge.balance_amount ?? num(pledge.total_amount) - num(pledge.received_amount),
    );
    if (balance <= 0) continue;
    pledgeBucket.pending += balance;
    pledgeBucket.count += 1;
  }

  const order: IncomeChannelId[] = [
    'online',
    'platform',
    'grants',
    'daf',
    'securities',
    'in_kind',
    'pledged',
    'events',
    'mail',
    'other',
  ];

  return order.map((id) => {
    const bucket = buckets.get(id) ?? emptyBucket();
    const railLive =
      (id === 'online' && Boolean(input.onlineConnected)) ||
      (id === 'platform' && Boolean(input.platformConnected));

    const channel = settle(
      { id, ...CHANNEL_COPY[id], isPromised: CHANNEL_COPY[id].isPromised ?? false },
      bucket,
      railLive,
    );

    // A pledge channel is measured entirely in promises, so `count` describes
    // the pending figure rather than a recorded one.
    if (id === 'pledged') {
      return {
        ...channel,
        amount: null,
        state: bucket.count > 0 ? 'recorded' : 'available',
      };
    }
    if (id === 'in_kind' && inventoryHeld > 0) {
      return {
        ...channel,
        amount: (channel.amount ?? 0) + inventoryHeld,
        state: 'recorded',
      };
    }
    return channel;
  });
};

/** Money actually received across every channel, or null when nothing is recorded. */
export const totalRecorded = (channels: IncomeChannel[]): number | null => {
  const total = channels.reduce((sum, channel) => sum + (channel.amount ?? 0), 0);
  return channels.some((channel) => channel.amount !== null) ? total : null;
};

/** Money in flight across every channel, or null when there is none. */
export const totalPending = (channels: IncomeChannel[]): number | null => {
  const total = channels.reduce((sum, channel) => sum + (channel.pendingAmount ?? 0), 0);
  return total > 0 ? total : null;
};
