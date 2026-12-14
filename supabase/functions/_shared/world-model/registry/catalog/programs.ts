/**
 * Handler for list_active_programs.
 *
 * Supports bounded pagination up to 25 rows (default 15), optional case-insensitive
 * `query` substring filtering across `name`, `description`, `category`, and `location`,
 * optional `includeAllStatuses`, and automatic fallback to non-active workspace rows
 * (`draft`, `planned`, `paused`, `completed`) when an unfiltered active query returns
 * zero rows so seeded or draft programs are surfaced with their explicit `status`.
 *
 * No `any`. No em dashes.
 */

import type { CapabilityContext, CapabilityHandler } from '../types.ts';
import { clampLimit, fmtDate, toNumber } from '../helpers.ts';
import { programTotals } from '../programTotals.ts';

const SELECT_COLUMNS =
  'id, name, description, status, category, location, frequency, start_date, beneficiaries_served, budget, staff_count, updated_at';

const SEARCH_SCAN_CAP = 200;

function matchesProgramQuery(row: Record<string, unknown>, needleLower: string): boolean {
  const haystacks = [row.name, row.description, row.category, row.location];
  for (const field of haystacks) {
    if (typeof field === 'string' && field.toLowerCase().includes(needleLower)) {
      return true;
    }
  }
  return false;
}

async function queryProgramsTable(
  ctx: CapabilityContext,
  opts: { activeOnly: boolean; rowCap: number },
): Promise<{ rows: Array<Record<string, unknown>>; error: string | null }> {
  let builder = ctx.db
    .from('nonprofit_programs')
    .select(SELECT_COLUMNS)
    .eq('nonprofit_id', ctx.nonprofitId!);
  if (opts.activeOnly) {
    builder = builder.eq('status', 'active');
  }
  const { data, error } = await builder
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(opts.rowCap);
  if (error) {
    return { rows: [], error: error.message || 'Failed to load programs' };
  }
  const rows = Array.isArray(data)
    ? data.filter(
        (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
      )
    : [];
  return { rows, error: null };
}

export const listActiveProgramsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 15);
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  const queryLower = query.toLowerCase();
  const includeAllStatuses = args.includeAllStatuses === true || query.length > 0;
  const fetchCap = query.length > 0 ? Math.max(limit, SEARCH_SCAN_CAP) : limit;

  const primary = await queryProgramsTable(ctx, {
    activeOnly: !includeAllStatuses,
    rowCap: fetchCap,
  });
  if (primary.error) {
    return { ok: false, error: primary.error };
  }

  let candidateRows = primary.rows;
  // When an unfiltered active-only query returns 0 rows, check non-active rows for the
  // same tenant so draft, planned, or seeded programs are surfaced with their status.
  if (candidateRows.length === 0 && !includeAllStatuses) {
    const fallback = await queryProgramsTable(ctx, {
      activeOnly: false,
      rowCap: limit,
    });
    if (!fallback.error && fallback.rows.length > 0) {
      candidateRows = fallback.rows;
    }
  }

  const matchedRows =
    queryLower.length > 0
      ? candidateRows.filter((row) => matchesProgramQuery(row, queryLower)).slice(0, limit)
      : candidateRows.slice(0, limit);

  const programs = matchedRows.map((r) => {
    const rawStatus =
      typeof r.status === 'string' && r.status.trim().length > 0 ? r.status.trim() : 'active';
    return {
      id: String(r.id ?? ''),
      name: (r.name as string) || 'Untitled program',
      status: rawStatus,
      summary: (r.description as string | null) ?? null,
      category: (r.category as string | null) ?? null,
      location: (r.location as string | null) ?? null,
      frequency: (r.frequency as string | null) ?? null,
      startDate: fmtDate(r.start_date as string | null),
      beneficiariesServed: toNumber(r.beneficiaries_served, 0),
      budget: toNumber(r.budget, 0),
      staffCount: toNumber(r.staff_count, 0),
    };
  });

  const totals = await programTotals(ctx);
  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      count: programs.length,
      matchedQuery: query.length > 0 ? query : null,
      ...totals,
      programs,
    },
    provenance: {
      source: 'nonprofit_programs',
      asOf: new Date().toISOString(),
    },
  };
};
