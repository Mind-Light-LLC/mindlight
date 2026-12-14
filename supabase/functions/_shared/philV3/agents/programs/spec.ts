/**
 * Phil Programs: the sub-agent spec (Dishant, 2026-09-23).
 *
 * Programs, impact and evidence: the middle of the operating loop (funding,
 * work, evidence, impact, funder). DATA ONLY. It names the tools Phil Programs
 * may use; the nested loop receives only those names out of what the parent
 * turn already holds, so this file can narrow Phil Programs but never widen it
 * past the parent's autonomy leash.
 *
 * Tools, and why each is here:
 *   reads   list_active_programs, get_program_detail (the spine: outcome
 *           targets, currents, last measured date, beneficiaries served; the
 *           only row-citable program read), get_program_surface_activity
 *           (whether a program's tools are in use), list_program_artifacts
 *           (the documents on file), list_open_work_items (what is waiting).
 *           list_active_programs, get_program_detail and list_open_work_items
 *           are PARENT_RETAINED (toolOwnership.ts): the parent keeps them as
 *           general context and this agent gets them too. The two program
 *           evidence reads leave the parent while this agent is offered.
 *   shared  list_awarded_grants, list_grant_allocations. See the seam below.
 *   none    specialists, staged skills and actions. program_health,
 *           program_intake and the progress-report recipe are keyword-routed
 *           skills, not in-turn tools (specialistTools.ts and
 *           stagedSpecialistTools.ts do not wrap them), so naming them here would
 *           hand the loop nothing. Wrapping them is its own cell.
 *
 * THE GRANTS SEAM, DECIDED HERE.
 *   - Phil Grants OWNS the grant record: the pipeline, awards, allocations, and
 *     the two grant actions (record_awarded_grant, propose_grant_allocation).
 *     Phil Programs names neither action, and "which program does this award
 *     pay for" routes to Phil Grants (the description says so).
 *   - Phil Programs OWNS the program record and what it proves: outcomes,
 *     evidence, and the funder progress report written from them.
 *   - The report needs to know which funder and award it is for, so Phil
 *     Programs READS list_awarded_grants and list_grant_allocations. That is
 *     SHARED ownership (toolOwnership.ts rule 3): both already left the parent's
 *     offer because Grants names them, and naming them here takes nothing from
 *     Grants, which keeps them. It changes no one's offer.
 *   - grant_outcome (recording a funded or declined decision plus measured
 *     program outcomes) stays with Grants when it earns a wrap: its gate is a
 *     submitted application and its primary write is the application decision.
 *     Programs reads the outcomes it records from the program spine.
 *   - Spend against a grant is Phil Auditor's (get_grant_spend), not named here.
 *
 * NOT NAMED, on purpose: list_program_campaigns (fundraising, the development
 * side), list_coordination_loops (volunteer enquiries, team domain),
 * get_program_cost_snapshot (the books, Phil Auditor), and the Mission Ledger
 * pair (organization identity, kept by the parent).
 *
 * The budget and deadline are RATIONS, to be registered in
 * scripts/audit/shim_registry.json as `subagent-programs-budget` by the cell
 * that adds this agent to the catalog. No `any`, no em dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import { PROGRAMS_DESCRIPTION, PROGRAMS_IDENTITY, PROGRAMS_TASK_RULES } from './prompt.ts';

/** The program reads Phil Programs uses, by capability name. */
export const PROGRAMS_READS: readonly string[] = [
  'list_active_programs',
  'get_program_detail',
  'get_program_surface_activity',
  'list_program_artifacts',
  'list_open_work_items',
];

/** Grant reads shared with Phil Grants, read only to address a funder report. */
export const PROGRAMS_SHARED_GRANT_READS: readonly string[] = [
  'list_awarded_grants',
  'list_grant_allocations',
];

/**
 * Six reads: resolve the program, read its detail, its activity and its
 * documents, and one grant lookup for a funder report, with one to spare. No
 * stages: this agent names no action.
 */
export const PROGRAMS_BUDGET: SubAgentBudget = { reads: 6, actions: 0 };

/** Wall clock for one delegation, under the shared 40 s cap. Reads only, no web. */
export const PROGRAMS_DEADLINE_MS = 30_000;

export const spec: SubAgentSpec = {
  id: 'programs',
  label: 'Phil Programs',
  toolName: 'delegate_to_programs',
  description: PROGRAMS_DESCRIPTION,
  identity: PROGRAMS_IDENTITY,
  taskRules: PROGRAMS_TASK_RULES,
  readCapabilities: [...PROGRAMS_READS, ...PROGRAMS_SHARED_GRANT_READS],
  specialistSkills: [],
  stagedSkills: [],
  actionCapabilities: [],
  tier: 'balanced',
  budget: { ...PROGRAMS_BUDGET },
  deadlineMs: PROGRAMS_DEADLINE_MS,
  // Every answer is a claim about the organization's own programs: no read, no answer.
  requiresToolEvidence: true,
};
