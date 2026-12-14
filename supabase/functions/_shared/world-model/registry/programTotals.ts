/**
 * Exact program counts for `list_active_programs` (2026-10-11).
 *
 * "How many programs do we run?" is answered on the Home "Programs" card, which
 * counts EVERY `nonprofit_programs` row for the org, whatever its status
 * (src/features/home/HomeView.tsx `programCount: model.programs.length`, read by
 * `queryPrograms` in structuredQuery.ts). `list_active_programs` returns at most
 * ten ACTIVE rows and a `count` of what it returned, so on the 2026-10-11 parity
 * run Phil listed 7 programs in a table and never stated the Home figure of 9.
 *
 * This adds the two numbers a person means, computed here so the model never
 * counts rows: `totalPrograms` (the Home figure) and `activeTotal`. Both are
 * null when the count cannot be read completely, with a reason, never a guess.
 */

import type { CapabilityContext } from './types.ts';

/** Past this many rows the count is refused rather than stated from a partial read. */
const COUNT_CAP = 1000;

export interface ProgramTotals {
  totalPrograms: number | null;
  activeTotal: number | null;
  isPartialSample: boolean;
  authoritativeTotalTool: 'list_active_programs';
  latestUpdatedAt: string | null;
  totalsNote: string;
}

export interface ReadSliceCoverage {
  readonly complete: boolean;
  readonly returned: number;
  readonly returnedCount: number;
  readonly total: number | null;
  readonly totalCount: number | null;
  readonly limit: number;
  readonly isSample: boolean;
  readonly isPartialSample: boolean;
  readonly authoritativeTotalTool: string | null;
}

type CountFilter = {
  eq: (column: string, value: unknown) => CountFilter;
  neq: (column: string, value: unknown) => CountFilter;
} & PromiseLike<{ count?: number | null; error: { message: string } | null }>;

type CountTable = {
  select: (columns: string, opts: { count: 'exact'; head: true }) => CountFilter;
};

/**
 * Head-only PostgREST exact count scoped to `ctx.nonprofitId`. Returns null when
 * a test double or transport does not supply an exact count so callers never guess.
 */
export async function exactNonprofitRowCount(
  ctx: CapabilityContext,
  table: string,
  filters?: {
    readonly eq?: ReadonlyArray<readonly [string, unknown]>;
    readonly neq?: ReadonlyArray<readonly [string, unknown]>;
  },
): Promise<number | null> {
  if (!ctx.nonprofitId) return null;
  try {
    const tableRef = ctx.db.from(table) as unknown as CountTable;
    let query = tableRef
      .select('id', { count: 'exact', head: true })
      .eq('nonprofit_id', ctx.nonprofitId);
    for (const [col, val] of filters?.eq ?? []) {
      if (typeof query.eq === 'function') query = query.eq(col, val);
    }
    for (const [col, val] of filters?.neq ?? []) {
      if (typeof query.neq === 'function') query = query.neq(col, val);
    }
    const res = await query;
    return !res?.error && typeof res?.count === 'number' && res.count >= 0 ? res.count : null;
  } catch {
    return null;
  }
}

/**
 * Honest coverage metadata for bounded row-slice reads (`limit`).
 * Compatible with `philV3/agent/readCoverage.ts` (`returned`, `total`, `isSample`)
 * while surfacing explicit `returnedCount`, `totalCount`, `isPartialSample`, and
 * `authoritativeTotalTool` for workspace cards and grounded answers.
 */
export function buildSliceCoverage(input: {
  readonly returnedCount: number;
  readonly rawFetchedCount: number;
  readonly limit: number;
  readonly exactTotal: number | null;
  readonly authoritativeTotalTool: string | null;
}): ReadSliceCoverage {
  const complete =
    input.exactTotal !== null
      ? input.returnedCount >= input.exactTotal
      : input.rawFetchedCount < input.limit;
  const totalCount =
    input.exactTotal !== null ? input.exactTotal : complete ? input.returnedCount : null;
  const isPartialSample = !complete;
  return {
    complete,
    returned: input.returnedCount,
    returnedCount: input.returnedCount,
    total: totalCount,
    totalCount,
    limit: input.limit,
    isSample: isPartialSample,
    isPartialSample,
    authoritativeTotalTool: input.authoritativeTotalTool,
  };
}

export async function resolveSliceCoverage(
  ctx: CapabilityContext,
  table: string,
  input: {
    readonly returnedCount: number;
    readonly rawFetchedCount: number;
    readonly limit: number;
    readonly authoritativeTotalTool: string | null;
    readonly filters?: {
      readonly eq?: ReadonlyArray<readonly [string, unknown]>;
      readonly neq?: ReadonlyArray<readonly [string, unknown]>;
    };
  },
) {
  const exactTotal =
    input.rawFetchedCount < input.limit
      ? input.returnedCount
      : await exactNonprofitRowCount(ctx, table, input.filters);
  const coverage = buildSliceCoverage({ ...input, exactTotal });
  return {
    count: coverage.returnedCount,
    returnedCount: coverage.returnedCount,
    totalCount: coverage.totalCount,
    isPartialSample: coverage.isPartialSample,
    ...(coverage.authoritativeTotalTool !== null
      ? { authoritativeTotalTool: coverage.authoritativeTotalTool }
      : {}),
    coverage,
  };
}

export async function resolveAwardedGrantsCoverage(
  ctx: CapabilityContext,
  returnedCount: number,
  limit: number,
  truncated: boolean,
  status = 'awarded',
) {
  const exactTotal = truncated
    ? await exactNonprofitRowCount(ctx, 'nonprofit_grant_applications', {
        eq: [['status', status]],
      })
    : returnedCount;
  const coverage = buildSliceCoverage({
    returnedCount,
    rawFetchedCount: truncated ? limit : Math.min(returnedCount, limit - 1),
    limit,
    exactTotal,
    authoritativeTotalTool: 'list_grant_applications',
  });
  return {
    count: coverage.returnedCount,
    returnedCount: coverage.returnedCount,
    totalCount: coverage.totalCount,
    isPartialSample: coverage.isPartialSample,
    authoritativeTotalTool: coverage.authoritativeTotalTool,
    coverage,
  };
}

const NOTE =
  'totalPrograms counts every program on the Programs screen, the same figure as the Home ' +
  'Programs card; activeTotal counts the active ones. For "how many programs", state ' +
  'totalPrograms and how many are active.';

export async function programTotals(ctx: CapabilityContext): Promise<ProgramTotals> {
  const { data, error } = await ctx.db
    .from('nonprofit_programs')
    .select('status')
    .eq('nonprofit_id', ctx.nonprofitId!)
    .limit(COUNT_CAP + 1);
  const rows = Array.isArray(data)
    ? (data as Array<{ status?: unknown; updated_at?: unknown }>)
    : [];
  if (error || rows.length > COUNT_CAP) {
    return {
      totalPrograms: null,
      activeTotal: null,
      isPartialSample: true,
      authoritativeTotalTool: 'list_active_programs',
      latestUpdatedAt: null,
      totalsNote: 'The program count could not be read completely. Say so; do not count the list.',
    };
  }
  let latestUpdatedAt: string | null = null;
  for (const row of rows) {
    if (typeof row.updated_at === 'string' && row.updated_at.trim().length > 0) {
      const ts = row.updated_at.trim();
      if (latestUpdatedAt === null || ts > latestUpdatedAt) latestUpdatedAt = ts;
    }
  }
  return {
    totalPrograms: rows.length,
    activeTotal: rows.filter((row) => row.status === 'active').length,
    isPartialSample: false,
    authoritativeTotalTool: 'list_active_programs',
    latestUpdatedAt,
    totalsNote: NOTE,
  };
}
