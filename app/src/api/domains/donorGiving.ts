import { api } from '../client';

/**
 * Data module for the DERIVED giving rollups (`donor_giving_rollup`,
 * `donor_call_list`), added by `20260823070608_giving_rollups.sql`.
 *
 * These are views, not tables, and they are `security_invoker`, so every read
 * here is filtered by the caller's own RLS on `public.donations`. There is NO
 * service-role path in this module: staff see their org because
 * `user_has_capability(nonprofit_id, 'feature:financial_command_center')`
 * passes for them, and a signed-in donor would see a rollup of their own gifts
 * and nothing else. Neither case is special-cased here, which is the point.
 *
 * WHY THIS IS NOT `crm_contacts.total_given`. That column, plus `gift_count`,
 * `first_gift_date` and `last_gift_date`, already exists and is empty on all
 * 4,214 production contacts while the gifts backing them are present. A stored
 * rollup is a second copy that is wrong whenever its writer does not run. The
 * view cannot drift. See the migration header and the cell's
 * schema-attestation.md.
 */

/** Where a donor sits in the giving lifecycle. Assigned by `donor_call_list`. */
export type DonorLifecycleSegment = 'new' | 'active' | 'lybunt' | 'sybunt' | 'lapsed';

/** The closed set, for validating an untrusted filter value. */
export const DONOR_LIFECYCLE_SEGMENTS: readonly DonorLifecycleSegment[] = [
  'new',
  'active',
  'lybunt',
  'sybunt',
  'lapsed',
];

/**
 * Interim row type for `donor_call_list`. The migration in this cell is not
 * applied to the linked project yet, so the view is absent from the generated
 * `Database` type.
 *
 * TODO: npm run types:supabase (then swap for the generated Row)
 */
export interface DonorCallListRow {
  nonprofit_id: string;
  /** The `donorKey.ts` identity: email, else `name:<name>`. Joins to notes. */
  donor_key: string;
  crm_contact_id: string | null;
  display_name: string | null;
  email: string | null;
  first_gift_date: string | null;
  last_gift_date: string | null;
  gift_count: number;
  total_given: number | string | null;
  largest_gift: number | string | null;
  avg_gift: number | string | null;
  last_gift_amount: number | string | null;
  giving_years: number;
  has_recurring: boolean;
  /** A gift asked not to be listed publicly. It still counts toward totals. */
  has_anonymous_gifts: boolean;
  days_since_last_gift: number;
  segment: DonorLifecycleSegment;
  suggested_ask: number | string | null;
  /** 1 is soonest. See the migration for what each rank means. */
  call_priority: number;
}

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * views. Localized casts only (no `any`); remove when the generated type lands.
 * Mirrors the seam in `donorSegments.ts`.
 */
interface GivingOrder extends PromiseLike<{ data: unknown; error: ErrorShape }> {
  order(column: string, options: { ascending: boolean }): GivingOrder;
  limit(count: number): GivingOrder;
}
interface GivingFilter extends GivingOrder {
  eq(column: string, value: string): GivingFilter;
  in(column: string, values: readonly string[]): GivingFilter;
}
interface GivingTable {
  select(columns: string): GivingFilter;
}
interface GivingClient {
  from(table: string): GivingTable;
}

const CALL_LIST_VIEW = 'donor_call_list';

/**
 * Columns named explicitly, never `*`. A star select would silently return
 * whatever the view happens to expose, so a renamed column reads as `undefined`
 * at runtime instead of failing here.
 */
const CALL_LIST_COLUMNS =
  'nonprofit_id, donor_key, crm_contact_id, display_name, email, first_gift_date, ' +
  'last_gift_date, gift_count, total_given, largest_gift, avg_gift, last_gift_amount, ' +
  'giving_years, has_recurring, has_anonymous_gifts, days_since_last_gift, segment, ' +
  'suggested_ask, call_priority';

/** Default page size. The call list is a working list, not an export. */
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

export interface DonorCallListResult {
  data: DonorCallListRow[];
  error: ErrorShape;
}

export interface ListDonorCallListOptions {
  /** Restrict to these lifecycle segments. Omit for all of them. */
  segments?: readonly DonorLifecycleSegment[];
  /** Page size, clamped to [1, 500]. */
  limit?: number;
}

function asRows(data: unknown): DonorCallListRow[] {
  return Array.isArray(data) ? (data as DonorCallListRow[]) : [];
}

function client(): GivingClient {
  return api.supabase as unknown as GivingClient;
}

/** Clamp an untrusted page size into range. Pure. */
export function clampCallListLimit(limit: number | undefined): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

/** Drop anything that is not a known segment. Pure; never throws. */
export function validSegments(input: readonly string[] | undefined): DonorLifecycleSegment[] {
  if (!input) return [];
  return input.filter((value): value is DonorLifecycleSegment =>
    (DONOR_LIFECYCLE_SEGMENTS as readonly string[]).includes(value),
  );
}

/**
 * A numeric column off the view. Postgres `numeric` arrives as a string through
 * PostgREST, so every money field has to go through here rather than being
 * trusted as a number. Returns 0 for null/unparseable rather than NaN, so a
 * total never renders as "NaN" in front of a fundraiser.
 */
export function toAmount(value: number | string | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * The call list for one org: who to contact, in the order to contact them.
 *
 * Ordered by `call_priority` (1 = soonest) and then by lifetime value, so the
 * head of the list is the highest-yield conversation available today. Returns
 * empty (not an error) when signed out or missing the org id, matching the
 * other read modules.
 */
export async function listDonorCallList(
  nonprofitId: string,
  options: ListDonorCallListOptions = {},
): Promise<DonorCallListResult> {
  if (!nonprofitId) return { data: [], error: null };
  const requested = validSegments(options.segments);
  // Filtering to ALL five segments is equivalent to not filtering, because the
  // view's CASE is exhaustive (its else branch is 'lapsed'). Writing it this way
  // keeps the whole read in ONE chain that visibly ends in .limit(), instead of
  // a conditional reassignment that hides the bound from both a reader and the
  // query gate. `donorGiving.test.ts` asserts the two lists stay in step.
  const segments = requested.length > 0 ? requested : DONOR_LIFECYCLE_SEGMENTS;
  const res = await client()
    .from(CALL_LIST_VIEW)
    .select(CALL_LIST_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .in('segment', segments)
    .order('call_priority', { ascending: true })
    .order('total_given', { ascending: false })
    .limit(clampCallListLimit(options.limit));
  return { data: asRows(res.data), error: res.error };
}

/** One segment's contribution to the pipeline. */
export interface DonorLifecycleSummary {
  segment: DonorLifecycleSegment;
  donors: number;
  totalGiven: number;
  /** Sum of `suggested_ask` across the segment. The number worth calling for. */
  askTotal: number;
}

export interface CallListSummary {
  donors: number;
  totalGiven: number;
  askTotal: number;
  bySegment: DonorLifecycleSummary[];
}

/**
 * Roll a page of call-list rows into the headline figure: how many donors, what
 * they have given, and what the suggested asks add up to. Pure, so the same
 * arithmetic is used by the UI and by Phil and cannot disagree between them.
 *
 * Segments come back in `DONOR_LIFECYCLE_SEGMENTS` order rather than by size, so the
 * shape of the summary does not change as the data does.
 */
export function summarizeCallList(rows: readonly DonorCallListRow[]): CallListSummary {
  const bySegment = DONOR_LIFECYCLE_SEGMENTS.map((segment) => {
    const matching = rows.filter((row) => row.segment === segment);
    return {
      segment,
      donors: matching.length,
      totalGiven: matching.reduce((sum, row) => sum + toAmount(row.total_given), 0),
      askTotal: matching.reduce((sum, row) => sum + toAmount(row.suggested_ask), 0),
    };
  }).filter((entry) => entry.donors > 0);

  return {
    donors: rows.length,
    totalGiven: rows.reduce((sum, row) => sum + toAmount(row.total_given), 0),
    askTotal: rows.reduce((sum, row) => sum + toAmount(row.suggested_ask), 0),
    bySegment,
  };
}
