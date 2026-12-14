/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SETUP INTERVIEW: when Phil raises a setup step, and in what shape
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Pure and side-effect free, so the behavioral rule of guided setup can be
 * tested with no client, no network, and no model.
 *
 * The thing this module is really defending is RESTRAINT. Setup is an interview
 * whose byproduct is a configured workspace, not a checklist administered
 * conversationally, and the difference shows up almost entirely in when Phil
 * says NOTHING. Every branch below that returns `raise: false` is the feature.
 *
 * Three silences, in priority order, plus a fourth after Wave 1:
 *
 *   1. The user asked something. Answer them. Setup NEVER interrupts a question,
 *      because a product that redirects you to its own onboarding when you asked
 *      about a grant deadline is not a colleague.
 *   2. Setup already came up this session. One ask per visit. The next rung
 *      surfaces next time, which is what makes "a little at a time" real rather
 *      than a claim, and what stops the thread turning into a queue of forms.
 *   3. Nothing is outstanding. Everything is settled, or the only unsettled work
 *      is parked with someone else.
 *   4. Org Record is Home. Gaps on the five-object record are the intake, so
 *      Phil does not walk the ladder as a 12-rung quiz even when rungs remain.
 *
 * Shape follows cost, and the card is deliberately rare:
 *   credential      -> 'card'    a browser navigation across a security
 *                                boundary, which should feel deliberate.
 *   derived         -> 'clarify' prose plus reply chips (PhilClarifyOption).
 *   owner_knowledge -> 'clarify' same.
 *
 * If everything rendered as a card, none of the cards would mean anything, and
 * the thread would read as an admin panel wearing a chat's clothes.
 */

/** The ladder columns this policy needs. Structural, so the edge does not mirror the full row. */
export interface SetupLadderRow {
  step_key: string;
  sort_index: number;
  cost: 'derived' | 'owner_knowledge' | 'credential';
  status: 'pending' | 'active' | 'waiting' | 'done' | 'skipped';
  unlocks: string | null;
}

/** What the runtime knows about this turn, and nothing more. */
export interface SetupTurnContext {
  /**
   * The user's message is a question or a task of their own. Setup yields.
   * A turn where the user said "ok" or "thanks" is NOT this.
   */
  userBroughtTheirOwnTopic: boolean;
  /** Setup has already been raised once in this session. */
  raisedThisSession: boolean;
}

export type SetupTurnShape = 'clarify' | 'card';

export type SetupDecision =
  | { raise: false; reason: SetupSilenceReason }
  | { raise: true; step: SetupLadderRow; shape: SetupTurnShape };

/** Why Phil stayed quiet. Recorded so the silence is auditable rather than a shrug. */
export type SetupSilenceReason =
  | 'user_brought_their_own_topic'
  | 'already_raised_this_session'
  | 'nothing_outstanding'
  | 'org_record_is_intake';

/** Shape follows cost. The card is the credential handoff and nothing else. */
export function setupTurnShape(step: SetupLadderRow): SetupTurnShape {
  return step.cost === 'credential' ? 'card' : 'clarify';
}

/**
 * The next rung, or null. An in-flight step wins over a lower-ordered pending
 * one so returning mid-step lands where you were; a `waiting` step is never
 * re-raised and never blocks the rungs behind it.
 *
 * Deliberately the same rule as `selectNextSetupStep` on the client. The two
 * runtimes cannot import each other, so this is a knowing duplicate of a small
 * pure function rather than a shared module that neither runtime can hold.
 */
export function nextSetupStep(rows: readonly SetupLadderRow[]): SetupLadderRow | null {
  const ordered = [...rows].sort((a, b) => a.sort_index - b.sort_index);
  return (
    ordered.find((r) => r.status === 'active') ??
    ordered.find((r) => r.status === 'pending') ??
    null
  );
}

/** Should this turn raise setup, and how. */
export function decideSetupTurn(
  rows: readonly SetupLadderRow[],
  ctx: SetupTurnContext,
): SetupDecision {
  // 1. The user is here about something else. Setup never interrupts.
  if (ctx.userBroughtTheirOwnTopic) {
    return { raise: false, reason: 'user_brought_their_own_topic' };
  }
  // 2. One ask per session. The rest of the ladder waits for the next visit.
  if (ctx.raisedThisSession) {
    return { raise: false, reason: 'already_raised_this_session' };
  }
  // 3. Nothing outstanding, or everything outstanding is parked elsewhere.
  const step = nextSetupStep(rows);
  if (!step) return { raise: false, reason: 'nothing_outstanding' };

  // 4. Wave 1: the Org Record gaps are the intake. Do not walk workspace_setup
  // as a 12-rung quiz. Credential rungs still close when a connector reports
  // connected (PhilSetupLadderProgressMount); they are not interviewed here.
  return { raise: false, reason: 'org_record_is_intake' };
}

/**
 * The workspace tab a step brings to life, so the payoff can be named in the
 * org's own terms ("Finance is live") rather than generically ("step complete").
 * Null when the step turns nothing on, which is a real case and not an error.
 */
export function setupPayoffTab(step: SetupLadderRow): string | null {
  return step.unlocks && step.unlocks.trim() !== '' ? step.unlocks : null;
}
