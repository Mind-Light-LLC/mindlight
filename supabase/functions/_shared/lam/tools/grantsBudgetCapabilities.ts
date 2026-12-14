/**
 * Grant budget rebalance capability (cell T9, thread 6 "Check the Hartwell budget").
 *
 * After Phil reviews a teammate's grant budget and flags a line, it may STAGE a
 * fix that moves an amount, in integer cents, from one line of that budget to
 * another. The budget's total never changes: one line goes down by exactly the
 * amount the other goes up.
 *
 * The budget is one `grant_data_tables` record (one budget section of one grant
 * application). Its lines are the entries of that record's `rows`, each with an
 * `id` and an `amount_cents` cell, the shape the budget section editor saves.
 *
 * STAGE ONLY. Like the other grants edits, the Edge handler is a fail-closed
 * stub. The aware loop stages a `commits_on_approve` action, the work-item
 * bridge files it for approval through the existing approval path, and the move
 * runs in `src/api/domains/assistantActions/handlers/grantsBudgetRebalance.ts`
 * only after a named approver approves it. That handler re-reads the budget in
 * the caller's org and refuses, writing nothing, when:
 *   - the two lines sit in different budgets or different grants,
 *   - the amount is larger than the line it comes from,
 *   - either line no longer holds the cents Phil read (`from_cents_now`,
 *     `to_cents_now`), or the budget was saved again between that read and the
 *     write (the write is conditioned on the `updated_at` it read).
 *
 * A product fact (a budget edit under approval), not a model fact: no caps and
 * no prompt steering here. No cross-runtime import. No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityHandler,
  ParameterDef,
} from '../../world-model/registry/types.ts';

const stagedOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This budget fix is staged for approval only. The move runs through the ' +
      'assistantActions handler after a person approves it; it is not executable ' +
      'from the Edge capability path.',
  });

const BUDGET_ID =
  'The budget table id (grant_data_tables id) holding the line, from the grant review.';
const LINE_ID = 'The budget line id inside that budget table, from the grant review.';
const CENTS_NOW =
  'What this line holds right now, in integer cents, exactly as you read it in the review. ' +
  'The move is refused if the line no longer holds this amount.';

const cents = (description: string, minimum: number): ParameterDef => ({
  type: 'integer',
  description,
  minimum,
});

export const grantBudgetRebalance: Capability = {
  name: 'grant_budget_rebalance',
  description:
    'Use when a workspace user asks to fix a grant budget by moving money from one budget ' +
    'line to another line of the SAME grant budget, so the total stays the same: "fix the ' +
    'indirect line, move 1,200 from indirect to program supplies", "shift $500 from travel ' +
    'to evaluation on the Hartwell budget". Both lines must come from a budget you have ' +
    'read, with their current amounts. Do NOT use it to raise or lower the total, to set a ' +
    'rate when no line is named (ask which lines first), or to move money between two ' +
    'grants. Stages the move for approval and shows each line before and after. Never ' +
    'submits the application and never moves real money.',
  access: 'write',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      from_budget_id: { type: 'string', description: BUDGET_ID },
      from_line_id: { type: 'string', description: `${LINE_ID} The amount comes off this line.` },
      to_budget_id: {
        type: 'string',
        description: `${BUDGET_ID} Must be the same budget as from_budget_id.`,
      },
      to_line_id: { type: 'string', description: `${LINE_ID} The amount goes onto this line.` },
      amount_cents: cents(
        'How much to move, in integer cents (1200 dollars is 120000). Never more than the ' +
          'from line holds.',
        1,
      ),
      from_cents_now: cents(CENTS_NOW, 0),
      to_cents_now: cents(CENTS_NOW, 0),
    },
    required: [
      'from_budget_id',
      'from_line_id',
      'to_budget_id',
      'to_line_id',
      'amount_cents',
      'from_cents_now',
      'to_cents_now',
    ],
  },
  output: {
    type: 'object',
    description: 'Confirmation of the two lines changed and the unchanged total.',
    fields: { id: { type: 'string' }, message: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: stagedOnly,
  tags: ['grants', 'budget', 'edit'],
};
