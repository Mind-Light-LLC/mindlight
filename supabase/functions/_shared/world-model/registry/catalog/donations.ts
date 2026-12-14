/**
 * Handler for list_recent_donations and the two reads it leans on (the head count of the window
 * and the per-donor rollup), moved out of ../catalog.ts unchanged so that file stays an
 * assembler. The capability entry and its routing description remain in ../catalog.ts.
 */

import type { CapabilityHandler } from '../types.ts';
import { clampLimit, fmtDate } from '../helpers.ts';
import { giftSampleTotals, moneyValue, recordedCurrency } from '../financialEvidence.ts';

/**
 * How many completed gifts the window holds, counted by the database (RV5). The
 * list below is capped at `limit`, so without this a 10-gift sample looked like
 * every gift. Null when the count cannot be read: coverage then falls back to
 * "rows returned reached the limit", never to a guess.
 */
/**
 * The head-count slice of supabase-js. The registry's minimal `SupabaseClient`
 * leaves out the select options, so the count query is typed here; a client or
 * fake without them yields no `count` and the helper returns null.
 */
type CountFilter = {
  eq: (column: string, value: unknown) => CountFilter;
  gte: (column: string, value: unknown) => CountFilter;
  lte: (column: string, value: unknown) => CountFilter;
} & PromiseLike<{ count?: number | null; error: { message: string } | null }>;
type CountTable = {
  select: (columns: string, opts: { count: 'exact'; head: true }) => CountFilter;
};

async function countRecentDonations(
  ctx: Parameters<CapabilityHandler>[1],
  sinceIso: string,
  asOf: string,
): Promise<number | null> {
  try {
    const table = ctx.db.from('donations') as unknown as CountTable;
    const { count, error } = await table
      .select('id', { count: 'exact', head: true })
      .eq('nonprofit_id', ctx.nonprofitId!)
      .eq('status', 'completed')
      .gte('created_at', sinceIso)
      .lte('created_at', asOf);
    return !error && typeof count === 'number' ? count : null;
  } catch {
    return null;
  }
}

async function loadDonorTotalsByName(
  ctx: Parameters<CapabilityHandler>[1],
  donorNames: ReadonlySet<string>,
): Promise<Map<string, { total: number; count: number }>> {
  const byDonor = new Map<string, { total: number; count: number }>();
  if (donorNames.size === 0) return byDonor;
  try {
    const { data, error } = await ctx.db
      .from('donations')
      .select('donor_name, amount, is_anonymous')
      .eq('nonprofit_id', ctx.nonprofitId!)
      .eq('status', 'completed')
      .order('created_at', { ascending: false, nullsFirst: false })
      .limit(500);
    if (error || !Array.isArray(data)) return byDonor;
    for (const raw of data as Record<string, unknown>[]) {
      if (Boolean(raw.is_anonymous)) continue;
      const name = typeof raw.donor_name === 'string' ? raw.donor_name.trim() : '';
      if (!name || !donorNames.has(name)) continue;
      const amt = moneyValue(raw.amount);
      if (amt === null) continue;
      const cur = byDonor.get(name) ?? { total: 0, count: 0 };
      cur.total = Math.round((cur.total + amt) * 100) / 100;
      cur.count += 1;
      byDonor.set(name, cur);
    }
  } catch {
    // Fail-soft if a test fake does not support the query.
  }
  return byDonor;
}

export const listRecentDonationsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  const windowDays = clampLimit(args.windowDays, 1, 365, 90);
  const asOf = new Date().toISOString();
  const sinceIso = new Date(Date.parse(asOf) - windowDays * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await ctx.db
    .from('donations')
    .select(
      'id, created_at, received_date, amount, donor_name, donor_email, is_anonymous, fund, program_id, campaign, is_recurring, source, status, currency',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .eq('status', 'completed')
    .gte('created_at', sinceIso)
    .lte('created_at', asOf)
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load donations' };
  }

  const rows = Array.isArray(data) ? data : [];
  const total = await countRecentDonations(ctx, sinceIso, asOf);
  const complete = total !== null ? rows.length >= total : rows.length < limit;
  const namedDonors = new Set<string>();
  for (const row of rows) {
    const r = row as Record<string, unknown>;
    if (Boolean(r.is_anonymous)) continue;
    const name = typeof r.donor_name === 'string' ? r.donor_name.trim() : '';
    if (
      name &&
      name.toLowerCase() !== 'unknown donor' &&
      name.toLowerCase() !== 'anonymous donor'
    ) {
      namedDonors.add(name);
    }
  }
  const donorTotals = await loadDonorTotalsByName(ctx, namedDonors);
  const donations = rows.map((row) => {
    const r = row as Record<string, unknown>;
    const isAnon = Boolean(r.is_anonymous);
    const rawName = typeof r.donor_name === 'string' ? r.donor_name.trim() : '';
    const donorRollup = !isAnon && rawName ? donorTotals.get(rawName) : undefined;
    return {
      id: String(r.id ?? ''),
      receivedDate:
        fmtDate(r.received_date as string | null) || fmtDate(r.created_at as string | null),
      amount: moneyValue(r.amount),
      currency: recordedCurrency(r.currency),
      donorName: isAnon ? 'Anonymous donor' : ((r.donor_name as string | null) ?? 'Unknown donor'),
      ...(donorRollup && donorRollup.count >= 2
        ? { donorTotalGiven: donorRollup.total, donorGiftCount: donorRollup.count }
        : {}),
      fund: (r.fund as string | null) ?? null,
      programId: (r.program_id as string | null) ?? null,
      campaign: (r.campaign as string | null) ?? null,
      isRecurring: Boolean(r.is_recurring),
      source: (r.source as string | null) ?? null,
    };
  });

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      windowDays,
      count: donations.length,
      donations,
      sampleTotals: giftSampleTotals(donations),
      coverage: { complete, returned: rows.length, total, limit, isSample: !complete },
      queryScope: { dateField: 'created_at', start: sinceIso, end: asOf, status: 'completed' },
    },
    provenance: { source: 'donations', asOf },
  };
};
