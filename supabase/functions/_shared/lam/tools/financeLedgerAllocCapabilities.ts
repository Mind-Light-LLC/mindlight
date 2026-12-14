/**
 * Governed Finance Funds & Budgets capabilities (`GR-11`, `BD-06`).
 *
 *   grant_allocation_upsert   stage creating, updating, or approving a grant-to-program
 *                             funding allocation (`public.grant_allocations`)
 *   budget_create_or_approve  stage creating a draft annual budget, creating and approving
 *                             an active annual budget, or approving a draft budget (`public.budgets`)
 *
 * STAGE ONLY. Both Edge handlers fail closed; execution runs client-side in
 * `src/api/domains/assistantActions/handlers/financeLedgerAllocations.ts` only after
 * a named human approves the staged action card. Neither tool moves cash.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from '../../world-model/registry/types.ts';

const stageOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This finance record change is staged for human approval only. It executes in the Finance ' +
      'client handler after approval, never from the Edge.',
  });

export const grantAllocationUpsert: Capability = {
  name: 'grant_allocation_upsert',
  description:
    'Use when an authenticated workspace user asks to allocate an awarded grant to a program, ' +
    'adjust a proposed grant program allocation, or approve a proposed grant allocation: ' +
    '"allocate $25,000 of the Sierra grant to Youth Mentoring", "update that proposed grant ' +
    'allocation to $30,000", "approve the proposed Housing program allocation". Stages a ' +
    'governed grant_allocations write for human approval on Finances, Funds; nothing is ' +
    'persisted until approved, and no cash moves. Call list_awarded_grants and ' +
    'list_active_programs first so grant_id and program_id are verified workspace ids.',
  access: 'write',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      allocation_id: {
        type: 'string',
        description:
          'Existing proposed grant_allocations id when updating or approving an allocation.',
      },
      grant_id: {
        type: 'string',
        description: 'Awarded grant id (nonprofit_grants.id) from list_awarded_grants.',
      },
      program_id: {
        type: 'string',
        description: 'Program id (nonprofit_programs.id) receiving the funding allocation.',
      },
      allocated_amount: {
        type: 'number',
        description: 'Positive dollar amount to allocate from the grant award to the program.',
      },
      cost_category: {
        type: 'string',
        description: 'Optional allowed cost category for this program allocation.',
      },
      restriction_basis: {
        type: 'string',
        description: 'Optional restriction basis or grant agreement clause.',
      },
      time_window_start: {
        type: 'string',
        description: 'Optional allocation start date as YYYY-MM-DD.',
      },
      time_window_end: {
        type: 'string',
        description: 'Optional allocation end date as YYYY-MM-DD.',
      },
      approve: {
        type: 'boolean',
        description: 'Set true when approving a proposed allocation to committed status.',
      },
    },
    required: ['grant_id', 'program_id', 'allocated_amount'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that the grant allocation action was staged for approval.',
    fields: { staged: { type: 'boolean' } },
  },
  preconditions: { requiresAuth: true },
  handler: stageOnly,
  tags: ['finance', 'grants', 'edit', 'client-bridge'],
};

export const budgetCreateOrApprove: Capability = {
  name: 'budget_create_or_approve',
  description:
    'Use when an authenticated workspace user asks to create an annual operating budget or ' +
    'approve a draft annual budget into the active plan: "create a draft FY2027 annual budget ' +
    'for $350,000", "create and approve our FY2027 operating budget at $400,000", "approve the ' +
    'draft FY2027 budget". Stages a governed budgets write for human approval on Finances, ' +
    'Funds; nothing is persisted until approved, and no cash moves.',
  access: 'write',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        description:
          'Choose create_draft to save a draft budget, create_and_approve to create an active budget, or approve to activate an existing draft budget.',
        enum: ['create_draft', 'create_and_approve', 'approve'],
      },
      budget_id: {
        type: 'string',
        description: 'Existing draft budget id (budgets.id) when action is approve.',
      },
      name: {
        type: 'string',
        description: 'Annual budget title, such as FY2027 Annual Operating Budget.',
      },
      fiscal_year: {
        type: 'integer',
        description: 'Four-digit fiscal year between 2000 and 2100.',
      },
      total_amount: {
        type: 'number',
        description: 'Positive planned annual budget total in dollars.',
      },
      period_start: {
        type: 'string',
        description: 'Optional budget period start date as YYYY-MM-DD.',
      },
      period_end: {
        type: 'string',
        description: 'Optional budget period end date as YYYY-MM-DD.',
      },
    },
    required: ['action'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that the annual budget action was staged for approval.',
    fields: { staged: { type: 'boolean' } },
  },
  preconditions: { requiresAuth: true },
  handler: stageOnly,
  tags: ['finance', 'budgets', 'edit', 'client-bridge'],
};
