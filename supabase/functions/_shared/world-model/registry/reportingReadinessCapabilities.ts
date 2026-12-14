/**
 * Mid-market Wave 0: get_reporting_readiness
 * Count rules MUST match src/features/financials/utils/reportingReadinessModel.ts
 */

import type { Capability, CapabilityHandler } from './types.ts';

const AWARDED_STATUSES = new Set(['awarded', 'active', 'reporting', 'open', 'in_progress']);
const PIPELINE_STATUSES = new Set([
  'researching',
  'drafting',
  'in_review',
  'in review',
  'submitted',
  'pending',
]);
const COMPLETED_GIFT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'success']);

const GIFT_WINDOW_DAYS = 30;
const GRANT_DEADLINE_DAYS = 30;

/** Mirror src/features/financials/utils/operatingFinanceModel.classifyAttributionNeeds */
function needsExpenseAttention(row: Record<string, unknown>): boolean {
  const tt = String(row.transaction_type ?? 'expense');
  if (tt !== 'expense') return false;
  const hasProgram = Boolean(
    (row.program_id && String(row.program_id).trim()) ||
    (row.program_area && String(row.program_area).trim()),
  );
  const hasCategory = Boolean(row.category && String(row.category).trim());
  return !hasProgram || !hasCategory;
}

function parseTime(iso: unknown): number | null {
  if (typeof iso !== 'string' || !iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

function nextForm990DueDate(fiscalYearStartMonth: unknown, nowMs: number): string | null {
  const start = Number(fiscalYearStartMonth) || 1;
  const endMonth = start === 1 ? 12 : start - 1;
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const now = new Date(`${todayIso}T00:00:00Z`);
  for (let year = now.getUTCFullYear() - 1; year <= now.getUTCFullYear() + 1; year += 1) {
    const due = new Date(Date.UTC(year, endMonth - 1 + 5, 15));
    if (due >= now) return due.toISOString().slice(0, 10);
  }
  return null;
}

const getReportingReadinessHandler: CapabilityHandler = async (_args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) {
    return { ok: false, error: 'nonprofitId required' };
  }

  const asOf = Date.now();
  const giftCutoffIso = new Date(asOf - GIFT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const [txnRes, grantRes, giftRes, orgRes] = await Promise.all([
    ctx.db
      .from('financial_transactions')
      .select('id, transaction_type, program_id, program_area, category')
      .eq('nonprofit_id', nonprofitId)
      .limit(500),
    ctx.db
      .from('nonprofit_grant_applications')
      .select('id, status, program_id, reminder_date, decision_date, amount_awarded')
      .eq('nonprofit_id', nonprofitId)
      .limit(200),
    ctx.db
      .from('donations')
      .select('id, status, amount, created_at, thanked_at')
      .eq('nonprofit_id', nonprofitId)
      .gte('created_at', giftCutoffIso)
      .limit(200),
    Promise.resolve(
      ctx.db
        .from('nonprofits')
        .select('id, fiscal_year_start_month')
        .eq('id', nonprofitId)
        .limit(1),
    ).catch(() => ({ data: null, error: null })),
  ]);

  // thanked_at may not exist yet; retry without it if schema cache errors.
  let gifts: Record<string, unknown>[] = [];
  let thankYouColumnAvailable = true;
  if (giftRes.error) {
    const msg = String(giftRes.error.message || '');
    if (msg.includes('thanked_at') || msg.includes('column')) {
      thankYouColumnAvailable = false;
      const retry = await ctx.db
        .from('donations')
        .select('id, status, amount, created_at')
        .eq('nonprofit_id', nonprofitId)
        .gte('created_at', giftCutoffIso)
        .limit(200);
      if (retry.error) {
        return { ok: false, error: retry.error.message || 'Failed to load donations' };
      }
      gifts = Array.isArray(retry.data) ? (retry.data as Record<string, unknown>[]) : [];
    } else {
      return { ok: false, error: giftRes.error.message || 'Failed to load donations' };
    }
  } else {
    gifts = Array.isArray(giftRes.data) ? (giftRes.data as Record<string, unknown>[]) : [];
  }

  if (txnRes.error) {
    return { ok: false, error: txnRes.error.message || 'Failed to load transactions' };
  }
  if (grantRes.error) {
    return { ok: false, error: grantRes.error.message || 'Failed to load grants' };
  }

  const txns = Array.isArray(txnRes.data) ? (txnRes.data as Record<string, unknown>[]) : [];
  const grants = Array.isArray(grantRes.data) ? (grantRes.data as Record<string, unknown>[]) : [];

  let uncodedExpenseCount = 0;
  for (const row of txns) {
    if (needsExpenseAttention(row)) uncodedExpenseCount += 1;
  }

  let grantsNeedingAttentionCount = 0;
  for (const g of grants) {
    const status = String(g.status ?? '')
      .trim()
      .toLowerCase();
    const hasProgram = Boolean(g.program_id && String(g.program_id).trim());
    if (AWARDED_STATUSES.has(status) && !hasProgram) {
      grantsNeedingAttentionCount += 1;
      continue;
    }
    if (PIPELINE_STATUSES.has(status)) {
      const dl = parseTime(g.reminder_date);
      if (dl != null) {
        const days = (dl - asOf) / (24 * 60 * 60 * 1000);
        if (days >= 0 && days <= GRANT_DEADLINE_DAYS) grantsNeedingAttentionCount += 1;
      }
    }
  }

  let unthankedGiftCount = 0;
  for (const g of gifts) {
    const status = String(g.status ?? 'completed')
      .trim()
      .toLowerCase();
    if (status && !COMPLETED_GIFT_STATUSES.has(status)) continue;
    const thanked = g.thanked_at != null && String(g.thanked_at).trim();
    if (thanked) continue;
    unthankedGiftCount += 1;
  }

  const incompleteness: string[] = [];
  if (txns.length === 0) incompleteness.push('No financial transactions loaded yet.');
  if (grants.length === 0) incompleteness.push('No grant applications loaded yet.');
  if (gifts.length === 0) incompleteness.push('No donations loaded yet.');
  if (!thankYouColumnAvailable || (gifts.length > 0 && unthankedGiftCount === gifts.length)) {
    incompleteness.push(
      'Thank-you trail is not recorded yet; recent completed gifts count as needing attention.',
    );
  }

  const orgRow =
    Array.isArray(orgRes?.data) && orgRes.data.length > 0
      ? (orgRes.data[0] as Record<string, unknown>)
      : null;
  const dueDate990 = nextForm990DueDate(orgRow?.fiscal_year_start_month, asOf);

  return {
    ok: true,
    data: {
      nonprofitId,
      uncodedExpenseCount,
      grantsNeedingAttentionCount,
      unthankedGiftCount,
      nextForm990DueDate: dueDate990,
      deepLinks: { spending: 'spending', grants: 'grants', donors: 'donors' },
      incompleteness,
      asOf: new Date(asOf).toISOString(),
    },
    provenance: {
      source: 'financial_transactions,nonprofit_grant_applications,donations,nonprofits',
      asOf: new Date(asOf).toISOString(),
    },
  };
};

export const getReportingReadiness: Capability = {
  name: 'get_reporting_readiness',
  description:
    'Use when the user asks what needs attention before board or funder reporting, ' +
    'when the next Form 990 is due, or for uncoded expenses, grants missing programs, or gifts to thank. ' +
    'Returns uncodedExpenseCount, grantsNeedingAttentionCount, unthankedGiftCount, nextForm990DueDate, ' +
    'deepLinks, and incompleteness notes. Does not invent remaining balances.',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: { type: 'object', properties: {}, required: [] },
  output: {
    type: 'object',
    description: 'Reporting readiness attention counts with honest incompleteness.',
    fields: {
      uncodedExpenseCount: { type: 'number' },
      grantsNeedingAttentionCount: { type: 'number' },
      unthankedGiftCount: { type: 'number' },
      nextForm990DueDate: { type: ['string', 'null'] },
      incompleteness: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['organization'], requiresAuth: true },
  handler: getReportingReadinessHandler,
  tags: ['finance', 'reporting', 'readiness', 'mid-market'],
};

export const REPORTING_READINESS_CAPABILITIES: readonly Capability[] = Object.freeze([
  getReportingReadiness,
]);
