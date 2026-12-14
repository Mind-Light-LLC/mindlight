/**
 * Phil autonomy policy (Edge / Deno runtime): governance over the MODEL.
 *
 * The autonomy level answers one question and only one: how far may the MODEL
 * go on its own inside this workspace. It never widens what a human may do, and
 * it never grants a capability the manifest withheld. It is a CEILING applied on
 * top of `actionWriteLevel`, so the composed rule is always
 * `min(capability grant, autonomy ceiling, role floor)`.
 *
 * DUPLICATION IS INTENTIONAL across runtimes. The level vocabulary mirrors
 * `src/api/domains/philAutonomy.ts` (Vite runtime); there is NO cross-runtime
 * import per `.claude/rules/edge-functions.md`. The client module remains the
 * product control (labels, the settings UI); THIS module is the server-enforced
 * boundary, which is the gap its own docstring names as the hardening follow-up.
 *
 * Pure constants + pure predicates. No I/O, no DB, no provider, no clock. No
 * `any`. No em dashes.
 */

import type { PhilWriteLevel } from './philCapabilityManifest.ts';

/** How far the model may act without a human. Mirrors the client vocabulary. */
export type PhilAutonomyLevel = 'ask' | 'safe' | 'full';

/** The closed level set, for runtime validation of an untrusted stored value. */
export const PHIL_AUTONOMY_LEVELS: readonly PhilAutonomyLevel[] = ['ask', 'safe', 'full'];

/**
 * The default when a workspace has never chosen. The MOST RESTRICTIVE level, so
 * an absent, malformed, or unreadable setting can only ever tighten the model's
 * reach, never loosen it. A storage fault must not become an autonomy grant.
 */
export const DEFAULT_PHIL_AUTONOMY_LEVEL: PhilAutonomyLevel = 'ask';

/**
 * Coerce an untrusted stored value to a level. Anything unrecognized (absent,
 * wrong type, a renamed level from a future client) falls to the restrictive
 * default rather than being interpreted generously. Pure; never throws.
 */
export function parseAutonomyLevel(raw: unknown): PhilAutonomyLevel {
  if (typeof raw !== 'string') return DEFAULT_PHIL_AUTONOMY_LEVEL;
  const value = raw.trim().toLowerCase();
  return (PHIL_AUTONOMY_LEVELS as readonly string[]).includes(value)
    ? (value as PhilAutonomyLevel)
    : DEFAULT_PHIL_AUTONOMY_LEVEL;
}

/**
 * Whether the aware loop may OFFER in-turn action tools at this level.
 *
 * At `ask` the model gets zero action tools, so it cannot even stage a write
 * proposal: it must answer, and a human starts any change from the product
 * surface. At `safe` and `full` the reviewed, bounded tool subset is offered.
 *
 * This is the customer-facing gate. The env flag
 * `PHIL_V3_ACTION_TOOLS_ENABLED` stays an outer emergency kill switch
 * (DEFAULT ON; `0` / `false` forces off everywhere regardless of level).
 */
export function autonomyAllowsActionTools(level: PhilAutonomyLevel): boolean {
  return level !== 'ask';
}

/**
 * Whether the aware loop may OFFER tools that only stage a proposal.
 *
 * Staging never executes. Ask must still be able to prepare a reviewable
 * proposal. Execution stays on autonomyAllowsModelCommit, which refuses a
 * model commit at ask.
 */
export function autonomyAllowsProposalTools(level: PhilAutonomyLevel): boolean {
  return (PHIL_AUTONOMY_LEVELS as readonly string[]).includes(level);
}

/**
 * Whether the MODEL may commit a write of this capability level on its own.
 *
 * `confirm` is never model-committable at any autonomy level: a confirm-level
 * action is defined as one a human explicitly confirms, and no setting may
 * delegate that. `none` is never committable because the manifest withheld it.
 * The remaining ladder is the only thing autonomy actually moves.
 *
 * Never consulted for a human actor: a person acting in the product is bounded
 * by their ROLE, not by the leash on the model.
 */
export function autonomyAllowsModelCommit(
  level: PhilAutonomyLevel,
  writeLevel: PhilWriteLevel,
): boolean {
  if (writeLevel === 'none' || writeLevel === 'confirm') return false;
  if (writeLevel === 'auto') return level === 'safe' || level === 'full';
  return level === 'full';
}
