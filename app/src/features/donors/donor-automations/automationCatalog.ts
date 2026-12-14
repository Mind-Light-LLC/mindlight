/**
 * The closed catalog of donor automation triggers and actions, plus the one
 * function that turns a rule into the English sentence a human reads.
 *
 * WHY THE SENTENCE LIVES HERE. The builder composes this exact string as the
 * user picks a trigger and an action, and the rule row renders the same string
 * afterwards. What you read while building is what you read forever, because
 * both call `describeRule`. There is no second wording anywhere.
 *
 * LOCKSTEP WITH THE DATABASE. `TRIGGER_KINDS` and `ACTION_KINDS` below must
 * match the CHECK constraints in
 * supabase/migrations/20260805143315_donor_automation_rules.sql. Adding a kind
 * here without adding it there raises 23514 on insert, which is the intended
 * loud failure.
 *
 * Pure, React-free, unit-tested.
 */
import type { DonorAutomationActionKind, DonorAutomationTriggerKind } from '@api';

/** Four triggers, deliberately. A fifth would need its own screen, not a row. */
export const TRIGGER_KINDS: readonly DonorAutomationTriggerKind[] = [
  'first_gift',
  'gift_at_or_above',
  'gone_quiet',
  'gift_anniversary',
];

/** Two actions, and neither of them sends anything. */
export const ACTION_KINDS: readonly DonorAutomationActionKind[] = [
  'create_task',
  'draft_thank_you',
];

/** The single number a human tunes for a trigger. One per trigger, on purpose. */
export interface TriggerParam {
  key: string;
  /** Label shown beside the input in the builder. */
  label: string;
  min: number;
  max: number;
  step: number;
  fallback: number;
  /** Rendered before the value in the input row ($ for money, nothing else). */
  prefix?: string;
}

export interface TriggerDefinition {
  label: string;
  param: TriggerParam;
  /** The "when" half of the sentence, with the tuned value substituted in. */
  phrase: (value: number) => string;
}

export interface ActionDefinition {
  label: string;
  /** The "then" half of the sentence. */
  phrase: string;
  /** Plain statement of the write it performs, shown under the builder. */
  governance: string;
}

/** Read one numeric setting out of an opaque jsonb config, with a fallback. */
export function readTriggerValue(
  config: Record<string, unknown> | null | undefined,
  param: TriggerParam,
): number {
  const raw = config?.[param.key];
  const parsed = typeof raw === 'string' ? parseFloat(raw) : Number(raw);
  if (!Number.isFinite(parsed)) return param.fallback;
  return Math.min(param.max, Math.max(param.min, parsed));
}

function money(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

export const TRIGGER_CATALOG: Record<DonorAutomationTriggerKind, TriggerDefinition> = {
  first_gift: {
    label: 'First gift received',
    param: {
      key: 'withinDays',
      label: 'Counts as new for',
      min: 1,
      max: 365,
      step: 1,
      fallback: 30,
    },
    phrase: (days) => `When a donor's first gift arrives and is less than ${days} days old`,
  },
  gift_at_or_above: {
    label: 'Gift at or above an amount',
    param: {
      key: 'minAmount',
      label: 'Gift of at least',
      min: 1,
      max: 1000000,
      step: 25,
      fallback: 500,
      prefix: '$',
    },
    phrase: (amount) => `When a donor gives ${money(amount)} or more`,
  },
  gone_quiet: {
    label: 'Donor has gone quiet',
    param: {
      key: 'cadenceMultiple',
      label: 'Quiet for this many times your usual gap',
      min: 1,
      max: 6,
      step: 0.5,
      fallback: 2,
    },
    phrase: (multiple) =>
      `When a donor has given nothing for ${multiple} times your own usual gap between gifts`,
  },
  gift_anniversary: {
    label: 'Anniversary of a first gift',
    param: {
      key: 'windowDays',
      label: 'Flag this many days ahead',
      min: 1,
      max: 90,
      step: 1,
      fallback: 14,
    },
    phrase: (days) => `When the anniversary of a donor's first gift is within ${days} days`,
  },
};

export const ACTION_CATALOG: Record<DonorAutomationActionKind, ActionDefinition> = {
  create_task: {
    label: 'Create a follow-up task',
    phrase: 'create a follow-up task for you',
    governance:
      'The task is posted to you through the same governed path a teammate uses. It reaches nobody outside your workspace.',
  },
  draft_thank_you: {
    label: 'Draft a thank-you for approval',
    phrase: 'draft a thank-you for approval',
    governance:
      'Phil writes the note and it is queued in Outreach > Sent & Pending. A person reads it and approves before a single word reaches the donor.',
  },
};

/**
 * The one-line plain-English restatement of a rule, e.g.
 * "When a donor gives $500 or more, draft a thank-you for approval."
 */
export function describeRule(
  triggerKind: DonorAutomationTriggerKind,
  triggerConfig: Record<string, unknown> | null | undefined,
  actionKind: DonorAutomationActionKind,
): string {
  const trigger = TRIGGER_CATALOG[triggerKind];
  const action = ACTION_CATALOG[actionKind];
  if (!trigger || !action) return 'This rule uses a setting this version does not recognise.';
  return `${trigger.phrase(readTriggerValue(triggerConfig, trigger.param))}, ${action.phrase}.`;
}
