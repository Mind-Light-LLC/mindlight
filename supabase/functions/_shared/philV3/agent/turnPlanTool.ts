/**
 * The `submit_plan` tool and the plan-check feedback (Edge / Deno runtime).
 * Track B of the Planning Agent program.
 *
 * Two halves of one exchange:
 *
 *   1. `buildSubmitPlanTool` is what the model calls to state its intended
 *      steps before it takes any of them.
 *   2. `buildPlanFeedback` is what it gets back: which steps stand, which do
 *      not, and the honest sentence to say for each one it may not take.
 *
 * The feedback is the load-bearing half. A rejected step is not silently
 * dropped and not merely logged: it comes back into the conversation naming
 * itself, so the model answers the user with the real limit instead of
 * attempting the step and producing a dead end. That is the difference between
 * an agent that says "I cannot change your billing plan, you do that in
 * Settings, Billing" and one that stages an action nothing will execute.
 *
 * Pure. No I/O, no provider, no DB, no `any`.
 */

import type { ProviderTool } from '../providers/types.ts';
import { ANSWER_STEP_CAPABILITY, MAX_PLAN_STEPS } from './turnPlan.ts';
import type { CheckedTurnPlan } from './turnPlan.ts';

/** The tool name the model sees. */
export const SUBMIT_PLAN_TOOL_NAME = 'submit_plan' as const;

/**
 * The planning tool. Deliberately small: an ordered list of capability names
 * with a clause each. It asks for NO free-form prose plan, because a prose plan
 * cannot be checked, and an unchecked plan is the thing this program exists to
 * replace.
 */
export function buildSubmitPlanTool(): ProviderTool {
  return {
    name: SUBMIT_PLAN_TOOL_NAME,
    description:
      'State the steps you intend to take on this turn, in order, BEFORE taking any of ' +
      'them. Name one capability per step, using the exact name of a tool you have been ' +
      'offered, and finish with a step named "' +
      ANSWER_STEP_CAPABILITY +
      '". Your plan is checked against what this workspace actually permits: any step ' +
      'naming something you may not do comes back to you with the reason, so plan for ' +
      'what you intend rather than what you hope. Keep it to the fewest steps that ' +
      `answer the question (at most ${MAX_PLAN_STEPS}).`,
    inputSchema: {
      type: 'object',
      properties: {
        steps: {
          type: 'array',
          description: 'The intended steps, in the order you will take them.',
          items: {
            type: 'object',
            properties: {
              capability: {
                type: 'string',
                description:
                  'The exact name of an offered tool, or "' +
                  ANSWER_STEP_CAPABILITY +
                  '" for the final step where you compose the reply.',
              },
              rationale: {
                type: 'string',
                description: 'One short clause on why this step is needed.',
              },
            },
            required: ['capability'],
          },
        },
      },
      required: ['steps'],
    },
  };
}

/** Phrase one rejected step for the model, naming the step and the reason. */
function rejectionLine(order: number, capability: string, message: string): string {
  return `Step ${order} ("${capability}"): ${message}`;
}

/**
 * The directive fed back after a plan is checked.
 *
 * Empty string when the plan is fully admissible AND nothing was truncated, so
 * a clean plan costs no extra prompt tokens and the turn proceeds exactly as it
 * would have. Every other case says precisely what changed and what to do.
 */
export function buildPlanFeedback(checked: CheckedTurnPlan): string {
  if (checked.ok && !checked.truncated) return '';

  const rejected = checked.steps.filter((entry) => entry.verdict.status === 'rejected');
  if (rejected.length === 0) return '';

  const lines: string[] = [
    'PLAN CHECK. Your plan was checked against what this workspace permits.',
  ];

  const notPermitted = rejected.filter(
    (entry) => entry.verdict.status === 'rejected' && entry.verdict.reason === 'not_permitted',
  );
  const unknown = rejected.filter(
    (entry) => entry.verdict.status === 'rejected' && entry.verdict.reason === 'unknown_capability',
  );
  const notOffered = rejected.filter(
    (entry) => entry.verdict.status === 'rejected' && entry.verdict.reason === 'not_offered',
  );
  const overBudget = rejected.filter(
    (entry) => entry.verdict.status === 'rejected' && entry.verdict.reason === 'over_budget',
  );
  const notOnPlan = rejected.filter(
    (entry) => entry.verdict.status === 'rejected' && entry.verdict.reason === 'not_on_plan',
  );

  if (notPermitted.length > 0) {
    lines.push(
      'These steps are NOT something you can do. Do not attempt them and do not stage an ' +
        'action for them. Tell the user plainly, using the reason given, and name where they ' +
        'do it themselves:',
    );
    for (const entry of notPermitted) {
      if (entry.verdict.status !== 'rejected') continue;
      lines.push(
        `  ${rejectionLine(entry.step.order, entry.step.capability, entry.verdict.message)}`,
      );
    }
  }

  if (notOnPlan.length > 0) {
    lines.push(
      'These steps need a plan this workspace is not on. Do not attempt them and do not ' +
        'stage an action for them. Tell the user which plan adds it and that an admin can ' +
        'change plans in Settings, Billing; do not describe it as something you can never do:',
    );
    for (const entry of notOnPlan) {
      if (entry.verdict.status !== 'rejected') continue;
      lines.push(
        `  ${rejectionLine(entry.step.order, entry.step.capability, entry.verdict.message)}`,
      );
    }
  }

  if (unknown.length > 0) {
    lines.push(
      'These steps named something that does not exist. Do not invent capabilities; use ' +
        'only the tools you were offered:',
    );
    for (const entry of unknown) {
      if (entry.verdict.status !== 'rejected') continue;
      lines.push(
        `  ${rejectionLine(entry.step.order, entry.step.capability, entry.verdict.message)}`,
      );
    }
  }

  if (notOffered.length > 0) {
    lines.push('These steps are real but not available on this turn:');
    for (const entry of notOffered) {
      if (entry.verdict.status !== 'rejected') continue;
      lines.push(
        `  ${rejectionLine(entry.step.order, entry.step.capability, entry.verdict.message)}`,
      );
    }
  }

  if (overBudget.length > 0) {
    lines.push(
      'These steps do not fit in this turn. Do the admissible steps, then tell the user ' +
        'what is left rather than running out of room mid-answer:',
    );
    for (const entry of overBudget) {
      if (entry.verdict.status !== 'rejected') continue;
      lines.push(
        `  ${rejectionLine(entry.step.order, entry.step.capability, entry.verdict.message)}`,
      );
    }
  }

  if (checked.admissible.length > 0) {
    const kept = checked.admissible.map((step) => step.capability).join(', ');
    lines.push(`Proceed with the rest of the plan: ${kept}.`);
  } else {
    lines.push(
      'No step of your plan can run. Answer from what you already know, and be plain about ' +
        'what you cannot do.',
    );
  }

  return lines.join('\n');
}
