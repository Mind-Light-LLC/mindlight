/**
 * Read an organization's logical clock (Edge / Deno runtime). The org clock,
 * cell 2 of 5: docs/engineering/ADR_ORG_CLOCK.md.
 *
 * `public.org_clock_current(p_nonprofit_id)` (20260911191251) returns the number
 * of the most recent event on the organization's Trail, or NULL for an org that
 * has never ticked and for a caller who is not a member. The aware runner reads
 * it ONCE at turn start, before grounding and before any tool call, so the value
 * is a LOWER bound on the history every read in the turn reflects: everything
 * through it was committed before the turn looked at anything.
 *
 * FAIL-SOFT, on purpose. A clock read that errors, times out, or returns a shape
 * this file does not recognise yields `null`, and the turn proceeds exactly as it
 * did before the clock existed. The number is a promise about history, and a
 * missing promise is honest; a turn refused because a telemetry read failed is
 * not. Nothing here throws.
 *
 * Narrow client seam so tests inject a stub without a Supabase client. Pure
 * apart from the single RPC. No `any`. No em dashes.
 */

/** The one call this module makes. A real SupabaseClient satisfies it. */
export interface OrgClockClient {
  rpc(
    fn: 'org_clock_current',
    args: { p_nonprofit_id: string },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** Accept a bigint the way PostgREST serialises it: a number, or a numeric string. */
export function parseOrgClock(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  }
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) return Number(value);
  return null;
}

/**
 * The organization's current clock, or `null` when it is unknown. Never throws.
 * An empty or missing `nonprofitId` short-circuits to `null` without a call:
 * the RPC's own tenant predicate would return nothing anyway.
 */
export async function readOrgClock(
  client: OrgClockClient,
  nonprofitId: string | null | undefined,
): Promise<number | null> {
  const id = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (id.length === 0) return null;
  try {
    const res = await client.rpc('org_clock_current', { p_nonprofit_id: id });
    if (res.error) return null;
    return parseOrgClock(res.data);
  } catch {
    return null;
  }
}

/**
 * The one line the model reads about its view of the organization's records.
 * Deliberately carries the TIME the view was taken and never the integer: the
 * number is telemetry (`phil_turns.observed_clock`, `meta.orgClock`) and the
 * product's rule is that people never see it as a number. Pure.
 */
export function buildOrgClockGrounding(orgClock: number | null, now: Date = new Date()): string {
  if (orgClock === null) return '';
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16);
  return (
    `Your view of this organization's records was taken at ${stamp} UTC. It includes ` +
    'everything recorded before that moment and nothing after it. If asked whether ' +
    'something is current or has changed, say when your view was taken rather than ' +
    'asserting that nothing has changed since.'
  );
}
