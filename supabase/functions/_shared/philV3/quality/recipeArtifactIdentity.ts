/**
 * How the artifact eval gate reads a RECIPE draft (Edge / Deno runtime).
 *
 * The gate classifies the letter recipes as high risk by skill name
 * (`thank_you_letter` -> outbound_letter, `appeal_letter` -> appeal_draft), but
 * its identity and safety checks only knew the specialist skills' draft shapes.
 * A recipe stages `draftAction.kind = 'recipe_output'` (the letter view and trace
 * line key on that kind), so every recipe letter failed twice whatever it said:
 * `identity_missing` (no donor, recipient, campaign or body field) and
 * `unsafe_action` (`recipe_output` never classifies to the letter's action).
 * Production, 2026-10-18 to 2026-12-02: 28 of 29 appeal letters and 3 of 3
 * thank-you letters held back for identity, none ever shown.
 *
 * The rules stay fail closed, in the recipe's own terms:
 *   - safety: the recipe's SLUG must classify to the same action, so a recipe
 *     cannot name itself one thing while staging another;
 *   - identity: `sender` (the org's real name, which the recipe reads from the
 *     org record, never model text) is required, plus, for a letter to donors,
 *     its `audience`, and for an appeal, a citation to the org's own records
 *     (the same rule an `appeal_draft` meets).
 *
 * Pure. No `any`. No em dashes.
 */

import { classifyActionName, type HighRiskAction } from './artifactEvalGate.ts';

/** The draft kind every recipe stages. */
export const RECIPE_OUTPUT_KIND = 'recipe_output';

type Rec = Record<string, unknown>;

function isRec(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function filled(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/** True when a staged draft action is a recipe's output. */
export function isRecipeOutput(draftAction: unknown): boolean {
  return isRec(draftAction) && draftAction.kind === RECIPE_OUTPUT_KIND;
}

/**
 * The high-risk action a staged draft says it is: a recipe by its slug, any
 * other draft by its kind. Null when it names none.
 */
export function stagedHighRiskAction(draftAction: Rec): HighRiskAction | null {
  return isRecipeOutput(draftAction)
    ? classifyActionName(draftAction.slug)
    : classifyActionName(draftAction.kind);
}

/** Whether a recipe draft names who it is for and where it comes from. */
export function recipeIdentityOk(
  action: HighRiskAction,
  draftAction: Rec,
  citesOwnRecords: boolean,
): boolean {
  if (!filled(draftAction.sender)) return false;
  switch (action) {
    case 'outbound_letter':
      return filled(draftAction.audience);
    case 'appeal_draft':
      return citesOwnRecords;
    default:
      // A grant draft or LOI needs a funder or opportunity no recipe carries.
      return false;
  }
}
