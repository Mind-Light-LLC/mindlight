/**
 * Derives `agent_runs.error_bucket` from a resolved envelope.
 *
 * WHY THIS EXISTS. Phil abstained on every hard turn from 2026-07-31 to
 * 2026-08-04 and the trace tables recorded THAT it abstained and never WHY:
 * `error_bucket` was hardcoded `null` at the call site, and no `agent_spans` row
 * carried an `error_message`. The three `ABSTAIN_CAUSE_*` codes added 2026-08-03
 * go to `console.error`, and the Supabase CLI has no `functions logs`
 * subcommand, so nothing that mattered was ever queryable. Four days.
 *
 * THE DISTINCTION THIS MAKES, and it is the whole point. An `abstained` envelope
 * has two structurally different causes that look identical to a reader:
 *
 *   1. Phil REACHED the model and honestly declined (no grounding, empty
 *      workspace, every sentence dropped by cite-or-strip). Working as designed.
 *   2. Phil NEVER reached the model (provider 400, loop threw, perceive threw).
 *      A fault, and the one that was invisible.
 *
 * `meta.provider` and `meta.modelId` are populated only once a provider call
 * resolves, so `abstained` with BOTH null is proof of case 2. That is derivable
 * from data already on the envelope, which is why this needs no change to the
 * envelope or step-stream contract (`.claude/rules/phil.md` requires surfacing
 * those before implementing).
 *
 * DELIBERATELY NOT the specific cause. Naming which of perceive / loop / provider
 * fired requires threading a code out of the skill, which IS a contract change.
 * This separates fault from non-fault, which is the distinction that would have
 * turned a four-day outage into one query:
 *
 *   select outcome, error_bucket, count(*) from agent_runs group by 1,2;
 *
 * A bucket is a coarse, low-cardinality label for grouping. It must never carry
 * a message, an org id, or anything a caller supplied.
 */

/** The envelope fields this derivation reads. Structural, so tests need no full envelope. */
export interface ErrorBucketInput {
  /** `envelope.status`: 'completed' | 'blocked' | 'clarify' | 'abstained'. */
  status: string;
  /** `envelope.meta.provider`. Null until a provider call resolves. */
  provider: string | null;
  /** `envelope.meta.modelId`. Null until a provider call resolves. */
  modelId: string | null;
}

/**
 * An abstain that never reached a model. THE FAULT BUCKET: a nonzero count here
 * means turns are failing, not declining. Alert on this one.
 */
export const ABSTAIN_NO_PROVIDER = 'abstain_no_provider' as const;

/**
 * An abstain that DID reach a model and declined on the merits (no grounding,
 * empty workspace, cite-or-strip removed every sentence). Expected, not a fault.
 */
export const ABSTAIN_GROUNDED = 'abstain_grounded' as const;

/**
 * A non-abstain turn that never reached a model. Rare, and worth seeing: it means
 * a deterministic fallback answered and MASKED a dead provider, which is exactly
 * how `build_card` kept reporting `completed` for four days while every model call
 * was failing.
 */
export const COMPLETED_NO_PROVIDER = 'completed_no_provider' as const;

/**
 * Returns the bucket for a resolved turn, or `null` when the turn is unremarkable
 * (it reached a model and did not abstain).
 *
 * Total by construction: an unrecognised status with a provider is simply `null`.
 * This runs in a fail-soft trace sink and must never throw.
 */
export function deriveErrorBucket(input: ErrorBucketInput): string | null {
  const reachedModel = input.provider !== null || input.modelId !== null;

  if (input.status === 'abstained') {
    return reachedModel ? ABSTAIN_GROUNDED : ABSTAIN_NO_PROVIDER;
  }

  // 'blocked' and 'clarify' are deliberate, pre-model outcomes: a governance gate
  // or a clarifying question legitimately answers without a provider call, so a
  // null provider there is normal and must NOT be bucketed as a fault.
  if (input.status === 'completed' && !reachedModel) {
    return COMPLETED_NO_PROVIDER;
  }

  return null;
}
