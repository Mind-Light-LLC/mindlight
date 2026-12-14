/**
 * `get_giving_summary`: the whole-period donations total, computed here.
 *
 * The server adds; the model never does. Every figure comes from the counting
 * rule in `givingSummaryModel.ts`, which mirrors Financials > Money In, so the
 * number Phil states is the number on the screen.
 *
 * Registered in catalog.ts (T452), offered in-turn by philV3/agent/readTools.ts,
 * and pre-read by the `giving_totals` grounding bundle. Coarse: an aggregate has
 * no row id, so it frames an answer and never mints a typed citation.
 *
 * The description's "Never add up list_recent_donations rows" is model steering,
 * declared as a compensation shim in scripts/audit/shim_registry.json.
 */

import { clampLimit } from './helpers.ts';
import type { Capability, CapabilityHandler, CapabilityContext } from './types.ts';
import {
  GIVING_PERIOD_KINDS,
  type GiftRow,
  type GivingPeriodKind,
  resolveGivingPeriod,
  summarizeGiving,
} from './givingSummaryModel.ts';

/** PostgREST's usual max-rows ceiling; each page asks for no more than this. */
export const GIFT_PAGE_SIZE = 1000;
/**
 * Pages one call may scan. Past this the total is refused rather than stated
 * from a partial read, because a partial total is exactly the defect this
 * capability exists to remove. Only the aggregate leaves the function.
 */
export const GIFT_PAGE_CAP = 25;

const GIFT_SELECT =
  'id, amount, currency, status, program_id, fund, is_agency_transaction, donor_name, note, received_date, created_at';

type ScanResult =
  { ok: true; rows: GiftRow[]; complete: boolean; pages: number } | { ok: false; error: string };

/**
 * Every gift row for the org in the period, keyset-paged on `id` so no page
 * boundary can drop or repeat a row regardless of the server's row ceiling.
 */
async function scanGifts(
  ctx: CapabilityContext,
  start: string | null,
  end: string,
): Promise<ScanResult> {
  const rows: GiftRow[] = [];
  let cursor: string | null = null;
  for (let page = 1; page <= GIFT_PAGE_CAP; page += 1) {
    let q = ctx.db
      .from('donations')
      .select(GIFT_SELECT)
      .eq('nonprofit_id', ctx.nonprofitId!)
      .lte('created_at', end);
    if (start) q = q.gte('created_at', start);
    if (cursor) q = q.gte('id', cursor);
    const { data, error } = await q.order('id', { ascending: true }).limit(GIFT_PAGE_SIZE);
    if (error) return { ok: false, error: 'Failed to load donations' };
    const batch: Array<Record<string, unknown>> = (Array.isArray(data) ? data : []) as Array<
      Record<string, unknown>
    >;
    // `gte` re-reads the cursor row; drop it. A short BATCH (not a short
    // `fresh`) is what proves the end, so a server ceiling cannot fake it.
    const fresh: Array<Record<string, unknown>> = cursor
      ? batch.filter((r) => String(r.id ?? '') !== cursor)
      : batch;
    for (const r of fresh) {
      rows.push({
        amount: r.amount,
        currency: r.currency,
        status: r.status,
        program_id: r.program_id,
        fund: r.fund,
        is_agency_transaction: r.is_agency_transaction,
        donor_name: r.donor_name,
        note: r.note,
        received_date: r.received_date,
        created_at: r.created_at,
      });
    }
    if (batch.length < GIFT_PAGE_SIZE || fresh.length === 0) {
      return { ok: true, rows, complete: true, pages: page };
    }
    cursor = String(fresh[fresh.length - 1].id ?? '');
    if (!cursor) return { ok: false, error: 'Donation rows are missing ids' };
  }
  return { ok: true, rows, complete: false, pages: GIFT_PAGE_CAP };
}

async function loadProgramLabels(
  ctx: CapabilityContext,
  ids: string[],
): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const { data, error } = await ctx.db
    .from('nonprofit_programs')
    .select('id, name')
    .eq('nonprofit_id', ctx.nonprofitId!)
    .in('id', ids)
    .limit(ids.length);
  if (error || !Array.isArray(data)) return {};
  const labels: Record<string, string> = {};
  for (const raw of data as Array<Record<string, unknown>>) {
    if (typeof raw.id === 'string' && typeof raw.name === 'string' && raw.name.trim()) {
      labels[raw.id] = raw.name.trim();
    }
  }
  return labels;
}

async function loadFiscalStartMonth(ctx: CapabilityContext): Promise<unknown> {
  const { data, error } = await ctx.db
    .from('nonprofits')
    .select('id, fiscal_year_start_month')
    .eq('id', ctx.nonprofitId!)
    .limit(1);
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return (data[0] as Record<string, unknown>).fiscal_year_start_month ?? null;
}

function periodKind(raw: unknown): GivingPeriodKind {
  return typeof raw === 'string' && (GIVING_PERIOD_KINDS as readonly string[]).includes(raw)
    ? (raw as GivingPeriodKind)
    : 'all_time';
}

export const getGivingSummaryHandler: CapabilityHandler = async (args, ctx) => {
  const kind = periodKind(args.period);
  const days = clampLimit(args.days, 1, 3650, 90);
  const fiscalStart = kind === 'fiscal_year_to_date' ? await loadFiscalStartMonth(ctx) : null;
  const period = resolveGivingPeriod(kind, new Date(), { days, fiscalYearStartMonth: fiscalStart });

  const scan = await scanGifts(ctx, period.start, period.end);
  if (!scan.ok) return { ok: false, error: scan.error };

  const scanned = scan.rows.length;
  if (!scan.complete) {
    return {
      ok: true,
      data: {
        nonprofitId: ctx.nonprofitId,
        period,
        totalReceived: null,
        totalReason: `More than ${scanned} gifts in this period; a complete total could not be read in one call. Say so; do not estimate.`,
        coverage: { complete: false, isSample: false, rowsScanned: scanned },
      },
      provenance: { source: 'donations', asOf: period.end },
    };
  }

  const programIds = [
    ...new Set(
      scan.rows
        .map((r) => (typeof r.program_id === 'string' ? r.program_id.trim() : ''))
        .filter(Boolean),
    ),
  ];
  const labels = await loadProgramLabels(ctx, programIds);
  const summary = summarizeGiving(scan.rows, labels);
  const startDay = period.start ? period.start.slice(0, 10) : null;
  const byReceived = startDay
    ? summarizeGiving(
        scan.rows.filter((r) => {
          // Effective gift date is coalesce(received_date, created_at::date),
          // mirroring 20260823070608_giving_rollups.sql and donorAggregate.ts,
          // so a gift whose received_date is null is dated by created_at
          // rather than silently dropped from the by-received subset.
          const giftDay =
            (typeof r.received_date === 'string' && r.received_date.slice(0, 10)) ||
            (typeof r.created_at === 'string' && r.created_at.slice(0, 10)) ||
            '';
          return giftDay !== '' && giftDay >= startDay;
        }),
        labels,
      )
    : null;

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      period,
      ...summary,
      ...(byReceived
        ? {
            totalByReceivedDate: byReceived.totalReceived,
            ...(byReceived.totalReceivedExcludingTestGifts !== undefined
              ? {
                  totalByReceivedDateExcludingTestGifts: byReceived.totalReceivedExcludingTestGifts,
                }
              : {}),
            giftCountByReceivedDate: byReceived.giftCount,
          }
        : {}),
      coverage: {
        complete: true,
        isSample: false,
        rowsScanned: scanned,
        rule: 'Every gift in the period whose status is empty or completed, excluding agency pass-through gifts. Same rule as Financials > Money In.',
      },
      queryScope: { dateField: 'created_at', start: period.start, end: period.end },
    },
    provenance: { source: 'donations,nonprofit_programs', asOf: period.end },
  };
};

const getGivingSummary: Capability = {
  name: 'get_giving_summary',
  description:
    'Use for ANY question about how much was given, raised, received or donated in total, or totals by program or fund. ' +
    'Returns the complete server-computed total of received gifts for a period (all time, calendar or fiscal year to date, or last N days), gift count, currency, and breakdowns by program and fund. ' +
    'State totalReceived (and when totalByReceivedDate or totalReceivedExcludingTestGifts is present and differs, state both figures clearly) exactly as returned; it matches the Money In screen. Never add up list_recent_donations rows, which are a sample. ' +
    'When totalReceived, byProgram or byFund is null, say why using the matching reason field; do not estimate.',
  access: 'read',
  scope: 'workspace',
  domain: 'donors',
  input: {
    type: 'object',
    properties: {
      period: {
        type: 'string',
        enum: [...GIVING_PERIOD_KINDS],
        description:
          'all_time (default, what Money In shows), calendar_year_to_date, fiscal_year_to_date, or last_n_days.',
      },
      days: {
        type: 'integer',
        description: 'Only for last_n_days: trailing window in days (1-3650). Default 90.',
        minimum: 1,
        maximum: 3650,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Complete giving totals for one period, never a sample.',
    fields: {
      period: { type: 'object' },
      totalReceived: { type: ['number', 'null'] },
      totalReason: { type: ['string', 'null'] },
      giftCount: { type: 'number' },
      currency: { type: ['string', 'null'] },
      byCurrency: { type: 'array' },
      byProgram: { type: ['array', 'null'] },
      byProgramReason: { type: ['string', 'null'] },
      byFund: { type: ['array', 'null'] },
      byFundReason: { type: ['string', 'null'] },
      excluded: { type: 'object' },
      coverage: { type: 'object' },
      queryScope: { type: 'object' },
    },
  },
  preconditions: { requiredEntities: ['donations'], requiresAuth: true },
  handler: getGivingSummaryHandler,
  tags: ['donors', 'fundraising', 'finance', 'totals'],
};

export const GIVING_SUMMARY_CAPABILITIES: readonly Capability[] = Object.freeze([getGivingSummary]);
