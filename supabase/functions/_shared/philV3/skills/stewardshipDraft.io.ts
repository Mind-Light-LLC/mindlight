/**
 * Phil stewardship_draft skill typed input / output (Edge / Deno runtime).
 *
 * Pure type module per the `<skill>.io.ts` pattern (mirrors donorBrief.io.ts): no
 * runtime, no I/O, no `any`. `stewardship_draft` is the sibling of `donor_brief`:
 * it resolves the SAME donor subject and reads the SAME giving history, but instead
 * of a rundown it produces a short, warm, CITED stewardship message the human can
 * approve and send. Because the resolution + ledger shapes are identical to
 * donor_brief's, they are REUSED here (there is precedent for a cross-skill import
 * inside `skills/`: grantSubmit imports grantReview.io.ts), so the two skills can
 * never drift on what a resolved donor or a citable gift looks like.
 *
 * The stewardship-specific shape is the `StewardshipKind` (which warm message to
 * draft). No cross-runtime import. No `any`. No em dashes.
 */

import type { DonorLedger, DonorLedgerGift, DonorMatch } from './donorBrief.io.ts';

// Re-export the reused resolution + ledger shapes so this skill's port + tests
// depend only on the stewardship module surface (they need not know they are
// donor_brief's shapes).
export type { DonorLedger, DonorLedgerGift, DonorMatch };

/**
 * The kind of stewardship message to draft. A closed union the client maps 1:1
 * from the three donor-attention buckets:
 *   - `thank_you` : a recent giver worth acknowledging (the "Say thank you" bucket).
 *   - `check_in`  : a longtime supporter gone quiet (the "Reaching out" bucket).
 *   - `welcome`   : a first-time giver worth welcoming (the "Welcome" bucket).
 */
export type StewardshipKind = 'thank_you' | 'check_in' | 'welcome';

/** Every valid `StewardshipKind`, for exhaustive parsing / validation. */
export const STEWARDSHIP_KINDS: readonly StewardshipKind[] = ['thank_you', 'check_in', 'welcome'];

/** True when `value` is a valid `StewardshipKind`. Pure; never throws. */
export function isStewardshipKind(value: unknown): value is StewardshipKind {
  return typeof value === 'string' && (STEWARDSHIP_KINDS as readonly string[]).includes(value);
}

/** The skill result, pre-draft. `abstained` drives the loop's `abstained` envelope. */
export interface StewardshipDraftResult {
  /** The stewardship message when exactly one donor resolved; null when the skill abstained. */
  message: string | null;
  /** The kind of message drafted, or null when the skill abstained before drafting. */
  kind: StewardshipKind | null;
  /** True when the query was empty, or resolved to zero or many donors. */
  abstained: boolean;
}
