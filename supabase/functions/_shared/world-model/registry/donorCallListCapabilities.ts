/**
 * Donor CALL LIST read capability (Edge / Deno runtime).
 *
 * Answers the one question a fundraiser actually asks: who do I call this week,
 * and for how much. Reads `public.donor_call_list`, the derived view added by
 * `20260823070608_giving_rollups.sql`, which carries lifecycle segment, a
 * suggested ask and a call priority per donor.
 *
 * WHY A VIEW AND NOT THE SIBLING CAPABILITIES. `list_top_donors` and
 * `list_lapsed_donors` in `donorReadCapabilities.ts` pull up to 5,000 donations
 * plus 5,000 contacts into the isolate and recompute RFM in TypeScript on EVERY
 * turn. This one is a single indexed read, and the segment boundaries are the
 * same for Phil, the UI and anyone with psql, because they are declared once in
 * SQL. Those two capabilities are deliberately left alone: replacing them is a
 * separate, reviewed change.
 *
 * PRIVACY, and the trap this walked into. The view exposes `email`, and this
 * capability does not return it. It also does not return `donor_key`, which is
 * the SUBTLE half: for an email-keyed donor the key IS their email address
 * (`donorKey.ts` derives it as `lower(trim(donor_email))`), so returning the
 * "identifier" would have handed the model every donor's email while the
 * `email` column sat correctly excluded. A test asserts the absence.
 *
 * The deep link is `crmContactId`, an opaque uuid, which is what the sibling
 * capabilities already use. Anything Phil later WRITES against a donor must
 * resolve the key server-side from that id rather than echo one back, per
 * `.claude/rules/security-truth.md`: the target is derived from the session,
 * never from model output.
 *
 * The view is `security_invoker`, so this read is filtered by the caller's own
 * RLS on `public.donations`. No service-role client is constructed here.
 *
 * No `any`. No em dashes.
 */

import { clampLimit, fmtDate } from './helpers.ts';
import type { Capability, CapabilityHandler } from './types.ts';

/** The closed lifecycle set the view assigns. Mirrors `src/api/domains/donorGiving.ts`. */
export const DONOR_LIFECYCLE_SEGMENTS = ['new', 'active', 'lybunt', 'sybunt', 'lapsed'] as const;

export type DonorLifecycleSegment = (typeof DONOR_LIFECYCLE_SEGMENTS)[number];

const CALL_LIST_VIEW = 'donor_call_list';

/**
 * Columns named explicitly, never `*`. `email` is deliberately absent from this
 * list so it cannot reach the model even by accident.
 */
const CALL_LIST_SELECT =
  'crm_contact_id, display_name, last_gift_date, gift_count, total_given, ' +
  'largest_gift, last_gift_amount, giving_years, has_recurring, days_since_last_gift, ' +
  'segment, suggested_ask, call_priority';

/** One donor as this capability reports them. No contact details. */
interface CallListEntry {
  crmContactId: string | null;
  name: string;
  segment: string;
  callPriority: number;
  suggestedAsk: number;
  totalGiven: number;
  largestGift: number;
  giftCount: number;
  givingYears: number;
  hasRecurring: boolean;
  lastGiftDate: string | null;
  daysSinceLastGift: number;
}

/**
 * Postgres `numeric` arrives as a string through PostgREST. Parsing it is not
 * optional: summing the raw values concatenates them, and a bare `Number()` on
 * null yields 0 while on garbage it yields NaN. Mirrors `toAmount` in
 * `src/api/domains/donorGiving.ts`.
 */
function toAmount(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toEntry(raw: unknown): CallListEntry {
  const row = raw as Record<string, unknown>;
  return {
    crmContactId: typeof row.crm_contact_id === 'string' ? row.crm_contact_id : null,
    name:
      typeof row.display_name === 'string' && row.display_name.trim().length > 0
        ? row.display_name
        : 'Unnamed donor',
    segment: String(row.segment ?? ''),
    callPriority: toAmount(row.call_priority),
    suggestedAsk: toAmount(row.suggested_ask),
    totalGiven: toAmount(row.total_given),
    largestGift: toAmount(row.largest_gift),
    giftCount: toAmount(row.gift_count),
    givingYears: toAmount(row.giving_years),
    hasRecurring: row.has_recurring === true,
    lastGiftDate: typeof row.last_gift_date === 'string' ? fmtDate(row.last_gift_date) : null,
    daysSinceLastGift: toAmount(row.days_since_last_gift),
  };
}

/** Keep only recognized segment names from untrusted model args. Pure. */
export function parseSegments(raw: unknown): DonorLifecycleSegment[] {
  // A bare string is accepted as a one-element list. The TOOL surface declares a
  // singular `segment` enum rather than an array, because P0 tool parameters may
  // not be structured (`tests/phil-tool-input-contract.test.ts`): JSON Schema
  // cannot express correlations between fields, so a model filling an array of
  // enums is a known mis-fill. Internal callers may still pass an array.
  const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  return values.filter(
    (value): value is DonorLifecycleSegment =>
      typeof value === 'string' && (DONOR_LIFECYCLE_SEGMENTS as readonly string[]).includes(value),
  );
}

const listDonorCallListHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  // `segment` is what the model sends (the declared, singular parameter);
  // `segments` stays readable for internal callers that already pass an array.
  const segments = parseSegments(args.segment ?? args.segments);

  // All five segments is equivalent to no filter (the view's CASE is
  // exhaustive), which keeps this a single chain that ends in a visible bound.
  const wanted: string[] = segments.length > 0 ? segments : [...DONOR_LIFECYCLE_SEGMENTS];

  const res = await ctx.db
    .from(CALL_LIST_VIEW)
    .select(CALL_LIST_SELECT)
    .eq('nonprofit_id', ctx.nonprofitId!)
    .in('segment', wanted)
    .order('call_priority', { ascending: true })
    .order('total_given', { ascending: false })
    .limit(limit);

  if (res.error) return { ok: false, error: 'Failed to load the donor call list' };

  const donors = Array.isArray(res.data) ? res.data.map((row) => toEntry(row)) : [];
  const askTotal = donors.reduce((sum, donor) => sum + donor.suggestedAsk, 0);

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      count: donors.length,
      // The headline number: what this list is worth if every ask lands. Stated
      // so Phil quotes a figure rather than describing the list qualitatively.
      askTotal,
      segmentsRequested: segments.length > 0 ? segments : 'all',
      donors,
    },
    provenance: {
      source: 'donor_call_list',
      asOf: new Date().toISOString(),
    },
  };
};

export const listDonorCallList: Capability = {
  name: 'list_donor_call_list',
  description:
    'Use when the user asks who to call, contact, thank, or ask for a gift this week, ' +
    'who is lapsing or about to lapse, or how much to ask a donor for. ' +
    'Returns each donor with a lifecycle segment (new, active, lybunt, sybunt, lapsed), ' +
    'a suggested ask amount, a call priority (1 is soonest), giving totals and recency, ' +
    'plus askTotal for the whole list. ' +
    'Does not return donor email, phone, or address.',
  access: 'read',
  scope: 'workspace',
  domain: 'donors',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum donors to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
      segment: {
        type: 'string',
        description:
          'Restrict to one lifecycle segment. Omit for all segments. ' +
          'lybunt = gave last year but not this one (highest yield). ' +
          'sybunt = gave some earlier year. active = gave within 12 months. ' +
          'new = one gift within 90 days. lapsed = no gift in 5 years.',
        enum: [...DONOR_LIFECYCLE_SEGMENTS],
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Prioritized donor call list with suggested asks, without contact details.',
    fields: {
      count: { type: 'number' },
      askTotal: { type: 'number' },
      donors: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['donations'], requiresAuth: true },
  handler: listDonorCallListHandler,
  tags: ['donors', 'fundraising', 'rfm', 'lapsed', 'stewardship'],
};

export const DONOR_CALL_LIST_CAPABILITIES: readonly Capability[] = [listDonorCallList];
