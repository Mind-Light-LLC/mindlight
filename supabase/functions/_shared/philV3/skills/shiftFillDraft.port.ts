/**
 * Phil shift_fill_draft read port (Edge / Deno runtime).
 *
 * The injectable seam for the one read this skill makes: resolve the volunteer
 * opportunities in the caller's organization that match a best-effort title
 * query. Tests inject a fake; the real port (a `volunteer_opportunities` read,
 * scoped to `nonprofit_id`) is wired in the registration cell, not here.
 * Reads only. No cross-runtime import. No `any`.
 */

import type { ShiftOpportunity } from './shiftFillDraft.io.ts';

/** The injectable port. The skill depends only on this interface. */
export interface ShiftFillDraftPort {
  /**
   * Opportunities of THIS nonprofit whose title matches `query`, newest first,
   * bounded by the port. An empty `query` returns the open (not full) ones.
   */
  findOpportunities(args: { nonprofitId: string; query: string }): Promise<ShiftOpportunity[]>;
}

/**
 * Typed port failure. A FIXED, non-sensitive message only; never the raw DB
 * error, SQL, or a secret.
 */
export class ShiftFillDraftPortError extends Error {
  constructor() {
    super('shift_fill_draft read failed');
    this.name = 'ShiftFillDraftPortError';
  }
}
