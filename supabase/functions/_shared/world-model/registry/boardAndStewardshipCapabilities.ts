/**
 * Wave 2-3 mid-market capabilities:
 * - get_board_money_pack (read)
 * - list_unthanked_gifts (read)
 * Count/pack rules align with client boardMoneyPackModel + reportingReadinessModel.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { summarizeFinancialEvidence } from './financialEvidence.ts';

const COMPLETED_GIFT = new Set(['completed', 'succeeded', 'paid', 'success']);
const GIFT_WINDOW_DAYS = 30;

function toNum(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

const getBoardMoneyPackHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'nonprofitId required' };

  const windowDays =
    typeof args.windowDays === 'number' && args.windowDays > 0 && args.windowDays <= 366
      ? Math.floor(args.windowDays)
      : 90;
  const end = new Date();
  const start = new Date(end.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const startIso = start.toISOString().slice(0, 10);

  const [txnRes, giftRes] = await Promise.all([
    ctx.db
      .from('financial_transactions')
      .select(
        'amount, transaction_type, transaction_date, fund_type, program_id, program_area, category, status',
      )
      .eq('nonprofit_id', nonprofitId)
      .gte('transaction_date', startIso)
      .lte('transaction_date', end.toISOString().slice(0, 10))
      .limit(1000),
    ctx.db
      .from('donations')
      .select('amount, status, created_at, currency')
      .eq('nonprofit_id', nonprofitId)
      .gte('created_at', start.toISOString())
      .lte('created_at', end.toISOString())
      .limit(1000),
  ]);

  if (txnRes.error) {
    return { ok: false, error: txnRes.error.message || 'Failed to load transactions' };
  }
  if (giftRes.error) {
    return { ok: false, error: giftRes.error.message || 'Failed to load donations' };
  }

  const txns = Array.isArray(txnRes.data) ? (txnRes.data as Record<string, unknown>[]) : [];
  const gifts = Array.isArray(giftRes.data) ? (giftRes.data as Record<string, unknown>[]) : [];

  return {
    ok: true,
    data: {
      nonprofitId,
      period: { start: start.toISOString(), end: end.toISOString() },
      ...summarizeFinancialEvidence(txns, gifts, 1000),
      asOf: end.toISOString(),
    },
    provenance: {
      source: 'financial_transactions,donations',
      asOf: end.toISOString(),
    },
  };
};

/** Most recent gifts one unthanked scan reads (a row budget, not a domain rule). */
const UNTHANKED_SCAN_CAP = 50;

const listUnthankedGiftsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'nonprofitId required' };

  const windowDays =
    typeof args.windowDays === 'number' && args.windowDays > 0 && args.windowDays <= 365
      ? Math.floor(args.windowDays)
      : GIFT_WINDOW_DAYS;
  const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

  let res = await ctx.db
    .from('donations')
    .select('id, donor_name, amount, status, created_at, thanked_at')
    .eq('nonprofit_id', nonprofitId)
    .gte('created_at', cutoff)
    .order('created_at', { ascending: false })
    .limit(UNTHANKED_SCAN_CAP);

  if (res.error && String(res.error.message || '').includes('thanked_at')) {
    res = await ctx.db
      .from('donations')
      .select('id, donor_name, amount, status, created_at')
      .eq('nonprofit_id', nonprofitId)
      .gte('created_at', cutoff)
      .order('created_at', { ascending: false })
      .limit(UNTHANKED_SCAN_CAP);
  }

  if (res.error) {
    return { ok: false, error: res.error.message || 'Failed to load donations' };
  }

  const rows = Array.isArray(res.data) ? (res.data as Record<string, unknown>[]) : [];
  // The scan reads at most UNTHANKED_SCAN_CAP gifts. When it fills, older unthanked
  // gifts in the window were never looked at, so the list is a sample (RV5).
  const scanComplete = rows.length < UNTHANKED_SCAN_CAP;
  const gifts = rows
    .filter((r) => {
      const status = String(r.status ?? 'completed').toLowerCase();
      if (status && !COMPLETED_GIFT.has(status)) return false;
      if (r.thanked_at && String(r.thanked_at).trim()) return false;
      return true;
    })
    .map((r) => ({
      id: String(r.id ?? ''),
      donorName: (r.donor_name as string | null) ?? null,
      amount: toNum(r.amount),
      createdAt: (r.created_at as string | null) ?? null,
    }));

  return {
    ok: true,
    data: {
      nonprofitId,
      count: gifts.length,
      windowDays,
      gifts,
      coverage: {
        complete: scanComplete,
        returned: gifts.length,
        total: scanComplete ? gifts.length : null,
        isSample: !scanComplete,
      },
    },
    provenance: { source: 'donations', asOf: new Date().toISOString() },
  };
};

export const getBoardMoneyPack: Capability = {
  name: 'get_board_money_pack',
  description:
    'Use for a board summary of recorded posted income and spending in a period. ' +
    'Returns nullable ledger flows, incomeByRestriction, separate giftReceipts by currency, coverage and incompleteness. ' +
    'These are not cash, net assets, or fund balances. Null totals are unknown; never infer unrestricted balances from gifts.',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      windowDays: {
        type: 'integer',
        description: 'Lookback days (1-366). Default 90.',
        minimum: 1,
        maximum: 366,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description:
      'Recorded period flows with explicit evidence limits; no verified cash or fund balances.',
    fields: {
      moneyIn: { type: ['number', 'null'] },
      moneyOut: { type: ['number', 'null'] },
      incomeByRestriction: { type: 'object' },
      giftReceipts: { type: 'object' },
      coverage: { type: 'object' },
      balances: { type: 'null' },
      topPrograms: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: getBoardMoneyPackHandler,
  tags: ['finance', 'board', 'reporting', 'mid-market'],
};

export const listUnthankedGifts: Capability = {
  name: 'list_unthanked_gifts',
  description:
    'Use when the user asks which gifts still need a thank-you, unthanked donations, or stewardship queue. ' +
    'Returns recent completed gifts without thanked_at. Does not return full PII beyond donor name when present.',
  access: 'read',
  scope: 'workspace',
  domain: 'donors',
  input: {
    type: 'object',
    properties: {
      windowDays: {
        type: 'integer',
        description: 'Lookback days (1-365). Default 30.',
        minimum: 1,
        maximum: 365,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Unthanked gift list.',
    fields: { count: { type: 'number' }, gifts: { type: 'array' }, coverage: { type: 'object' } },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: listUnthankedGiftsHandler,
  tags: ['donors', 'stewardship', 'thank-you', 'mid-market'],
};

export const BOARD_AND_STEWARDSHIP_CAPABILITIES: readonly Capability[] = Object.freeze([
  getBoardMoneyPack,
  listUnthankedGifts,
]);
