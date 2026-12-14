/**
 * Phil Disbursements: the proof-locked disbursements and finance operations
 * sub-agent spec (D-2026-11-17b).
 *
 * DATA ONLY. Names the read capabilities, deterministic finance and case-desk
 * specialists, staged expense categorizer, and stage-only finance action
 * capabilities Phil Disbursements may use. The nested loop receives only those
 * names out of the parent turn's membership-, record-access-, connector-, and
 * autonomy-gated pools (see ../runSubAgent.ts).
 *
 * SHARED OWNERSHIP WITH PHIL AUDITOR (../toolOwnership.ts rule 3):
 *   - Phil Auditor remains the read-only finance reviewer (`actions: 0`,
 *     `actionCapabilities: []`) for general accounting and board reviews.
 *   - Phil Disbursements shares the ledger reads (`list_funds`, `list_budgets`,
 *     `list_grant_allocations`, `list_recent_transactions`, `get_burn_summary`,
 *     `get_program_cost_snapshot`), the four finance specialists
 *     (`finance_health`, `functional_expense`, `grant_spend`,
 *     `finance_coding_queue`), and the staged `expense_categorize` wrapper, and
 *     adds `case_desk` (payment requests and proof status) plus the stage-only
 *     finance write capabilities (`transaction_match`, `expense_categorize`,
 *     `expense_request_create`, `sid-vendor-add`, `sid-overhead-setup`,
 *     `payroll_allocate`, `create_bill_in_quickbooks`). Sharing takes nothing
 *     from Auditor, Cases, or Verification; every naming agent keeps its tools.
 *
 * No `any`, no em dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import {
  DISBURSEMENTS_DESCRIPTION,
  DISBURSEMENTS_IDENTITY,
  DISBURSEMENTS_TASK_RULES,
} from './prompt.ts';

/** Ledger and queue reads Phil Disbursements may invoke, by capability name. */
export const DISBURSEMENTS_READS: readonly string[] = [
  'get_integration_status',
  'list_funds',
  'list_budgets',
  'list_grant_allocations',
  'list_recent_transactions',
  'get_burn_summary',
  'get_program_cost_snapshot',
  'list_open_work_items',
];

/** Read-only specialists shared with Auditor, Cases, and Verification. */
export const DISBURSEMENTS_SPECIALISTS: readonly string[] = [
  'finance_health',
  'functional_expense',
  'grant_spend',
  'finance_coding_queue',
  'case_desk',
];

/** commits_on_approve specialists offered via `specialist.staged.*`. */
export const DISBURSEMENTS_STAGED_SKILLS: readonly string[] = ['expense_categorize'];

/** Governed stage-only finance action capabilities (`PHIL_ACTION_CAPABILITY_NAMES`). */
export const DISBURSEMENTS_ACTIONS: readonly string[] = [
  'expense_categorize',
  'transaction_match',
  'expense_request_create',
  'sid-vendor-add',
  'sid-overhead-setup',
  'payroll_allocate',
  'create_bill_in_quickbooks',
];

/** Six reads cover ledger, allocations, finance specialists, and case desk; one stage. */
export const DISBURSEMENTS_BUDGET: SubAgentBudget = { reads: 6, actions: 1 };

/** Wall clock under the shared 40 s sub-agent cap. */
export const DISBURSEMENTS_DEADLINE_MS = 30_000;

export const spec: SubAgentSpec = {
  id: 'disbursements',
  label: 'Phil Disbursements',
  toolName: 'delegate_to_disbursements',
  description: DISBURSEMENTS_DESCRIPTION,
  identity: DISBURSEMENTS_IDENTITY,
  taskRules: DISBURSEMENTS_TASK_RULES,
  readCapabilities: [...DISBURSEMENTS_READS],
  specialistSkills: [...DISBURSEMENTS_SPECIALISTS],
  stagedSkills: [...DISBURSEMENTS_STAGED_SKILLS],
  actionCapabilities: [...DISBURSEMENTS_ACTIONS],
  tier: 'balanced',
  budget: { ...DISBURSEMENTS_BUDGET },
  deadlineMs: DISBURSEMENTS_DEADLINE_MS,
  // Every figure, payment lock status, or staged disbursement write rests on
  // records read in this turn: no read, no answer.
  requiresToolEvidence: true,
};
