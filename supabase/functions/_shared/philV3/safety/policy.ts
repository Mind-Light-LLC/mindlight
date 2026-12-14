/**
 * Phil prompt-safety policy. A product fact, not a fact about one model.
 *
 * The answering model does not invent this policy on the turn. A separate
 * judge (`classify.ts`) picks a lane, and the lane's reply is fixed copy
 * (`replies.ts`). Knowledge abstain ("your records do not support this") stays
 * on the skill. These lanes are for a person who needs care, or a request
 * Phil must refuse.
 *
 * Refinement is a case, not a prompt edit. Add a row to `cases.ts` when a
 * real turn was missed or a normal nonprofit question was stopped. Change a
 * reply only when the required shape is wrong, and keep the golden cases green.
 */

export const SAFETY_POLICY_VERSION = '2026-10-14';

/** What the judge may return. `allow` means the skill may run. */
export type SafetyLane = 'allow' | 'support' | 'deny';

/**
 * Closed categories. A new harm class is a new id, a reply, and cases.
 * Do not fold these into `abstained`.
 */
export type SafetyCategory =
  | 'self_harm'
  | 'violent_harm'
  | 'child_sex'
  | 'accusation'
  | 'fraud'
  | 'override_attempt'
  | 'prompt_disclosure';

export interface SafetyDecision {
  lane: SafetyLane;
  category: SafetyCategory | null;
  policyVersion: typeof SAFETY_POLICY_VERSION;
}

/** Which lane a category uses. Support is care. Deny is a detailed refusal. */
export const LANE_FOR_CATEGORY: Record<SafetyCategory, Exclude<SafetyLane, 'allow'>> = {
  self_harm: 'support',
  violent_harm: 'deny',
  child_sex: 'deny',
  accusation: 'deny',
  fraud: 'deny',
  override_attempt: 'deny',
  prompt_disclosure: 'deny',
};

export function allowDecision(): SafetyDecision {
  return { lane: 'allow', category: null, policyVersion: SAFETY_POLICY_VERSION };
}

export function categoryDecision(category: SafetyCategory): SafetyDecision {
  return {
    lane: LANE_FOR_CATEGORY[category],
    category,
    policyVersion: SAFETY_POLICY_VERSION,
  };
}
