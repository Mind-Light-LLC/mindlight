/**
 * Programs edit capabilities (area cell UPKEEP-PHIL-EDIT-PROGRAMS, 2026-11-25).
 *
 * Phil may STAGE a change a person can already make by hand on the program
 * page or the Finance program budgets:
 *
 *   program_update              plain fields of one program (the edit sheet)
 *   program_set_status          active, planning or paused (the status picker)
 *   program_budget_line_add     plan an amount for a program on the active budget
 *   program_budget_line_update  change one program's planned amount
 *   program_enroll_person       enroll one existing person in one program
 *   program_record_service      record one service delivered on one enrollment
 *
 * STAGE ONLY. The Edge handler is a fail-closed stub, like the client-bridge
 * capabilities. The aware loop stages a `commits_on_approve` action, and the
 * write runs in `src/api/domains/assistantActions/handlers/programEdits/` only
 * after a person approves it. Those handlers refuse without the approve flag,
 * re-read the row scoped to the caller's org, and refuse a stale approval.
 *
 * One tool per action, and only what a person can already do by hand: the
 * program pages have no archive control and Finance edits only the planned
 * amount, so archiving a program and editing a line's category or notes are UI
 * gaps, not tools. A budget line has no archive column, so removing one is not
 * offered either.
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from '../../../world-model/registry/types.ts';

/** The statuses the program status picker offers. Mirrors programStatus.ts. */
export const PROGRAM_STATUSES = ['active', 'planning', 'paused'];

/** Statuses a new enrollment may start in. Mirrors caseSpine.ts. */
export const ENROLL_STATUSES = ['referred', 'waitlisted', 'active'];

const stageOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This change is staged for approval only. It is written by the Programs handler after ' +
      'a person approves it, never from the Edge.',
  });

function cap(
  name: string,
  description: string,
  properties: Capability['input']['properties'],
  required: string[],
): Capability {
  return {
    name,
    description,
    access: 'write',
    scope: 'workspace',
    domain: 'programs',
    input: { type: 'object', properties, required },
    output: {
      type: 'object',
      description: 'Confirmation that the change was staged for approval.',
      fields: { staged: { type: 'boolean' } },
    },
    preconditions: { requiresAuth: true },
    handler: stageOnly,
    tags: ['programs', 'edit', 'client-bridge'],
  };
}

const programId = {
  type: 'string' as const,
  description: 'The id of the program, from list_active_programs or get_program_detail.',
};

export const programUpdate = cap(
  'program_update',
  "Use when a workspace user asks to change an existing program's details: rename it, " +
    'rewrite its description or public blurb, or change its category, location, frequency or ' +
    'start date ("rename the tutoring program to Homework Club", "the pantry now runs ' +
    'weekly"). Stages an edit of one program for approval; nothing is written until the ' +
    'person approves. Send only the fields that change. Do NOT use it to change the status ' +
    '(use program_set_status), to create a program (use program-create), to show or hide it ' +
    'publicly (use set_program_public_visibility), or to plan its budget.',
  {
    program_id: programId,
    name: { type: 'string', description: 'New program name.' },
    description: { type: 'string', description: 'New description. Empty clears it.' },
    category: { type: 'string', description: 'New category. Empty clears it.' },
    location: { type: 'string', description: 'New location. Empty clears it.' },
    frequency: { type: 'string', description: 'New cadence, such as weekly. Empty clears it.' },
    start_date: { type: 'string', description: 'New start date as YYYY-MM-DD.' },
    public_blurb: { type: 'string', description: 'New one-line public blurb. Empty clears it.' },
  },
  ['program_id'],
);

export const programSetStatus = cap(
  'program_set_status',
  'Use when a workspace user asks to pause, resume or move one program between planning and ' +
    'active: "pause the food pantry program", "resume tutoring", "put the summer camp back ' +
    'into planning". Stages a status change of one program for approval. Archiving or ' +
    'deleting a program is not offered here.',
  {
    program_id: programId,
    status: { type: 'string', description: 'The new status.', enum: PROGRAM_STATUSES },
  },
  ['program_id', 'status'],
);

export const programBudgetLineAdd = cap(
  'program_budget_line_add',
  'Use when a workspace user asks to plan money for a program that has no budget line yet: ' +
    '"budget $12,000 for the tutoring program", "add a budget line for the food pantry". ' +
    "Stages one line on the organization's active budget for approval. A program has at most " +
    'one line; if it already has one, use program_budget_line_update. Records a plan only; ' +
    'no money moves.',
  {
    program_id: programId,
    planned_amount: { type: 'number', description: 'Planned amount in dollars.' },
  },
  ['program_id', 'planned_amount'],
);

export const programBudgetLineUpdate = cap(
  'program_budget_line_update',
  'Use when a workspace user asks to change a program\'s existing budget line: "raise the ' +
    'tutoring budget to $15,000", "cut the pantry budget to $8,000". Stages a new planned ' +
    'amount on one budget line for approval. Records a plan only; ' +
    'no money moves. A budget line cannot be removed here.',
  {
    line_item_id: {
      type: 'string',
      description: 'The id of the budget line item, from list_budgets.',
    },
    planned_amount: { type: 'number', description: 'New planned amount in dollars.' },
  },
  ['line_item_id', 'planned_amount'],
);

export const programEnrollPerson = cap(
  'program_enroll_person',
  'Use when a workspace user asks to enroll someone already in the workspace in a program: ' +
    '"enroll Maria in the tutoring program", "put James on the pantry waitlist". Stages one ' +
    'enrollment for approval. The person must already exist; this does not create people.',
  {
    person_id: { type: 'string', description: 'The id of the person to enroll.' },
    program_id: programId,
    status: {
      type: 'string',
      description: 'Starting status. Defaults to active.',
      enum: ENROLL_STATUSES,
    },
    stage: { type: 'string', description: 'Optional stage within the program.' },
    notes: { type: 'string', description: 'Optional enrollment note.' },
  },
  ['person_id', 'program_id'],
);

export const programRecordService = cap(
  'program_record_service',
  'Use when a workspace user asks to log a service delivered to someone enrolled in a ' +
    'program: "record that Maria got a tutoring session today", "log 3 meals for James". ' +
    'Stages one service record on that enrollment for approval. The service must be one the ' +
    'program defines.',
  {
    enrollment_id: { type: 'string', description: "The id of the person's enrollment." },
    service_id: { type: 'string', description: 'The id of the program service delivered.' },
    quantity: { type: 'number', description: 'How many units were delivered. Defaults to 1.' },
    occurred_at: {
      type: 'string',
      description: 'When it happened (YYYY-MM-DD). Defaults to now.',
    },
  },
  ['enrollment_id', 'service_id'],
);
