/**
 * Phil Cases: the safety-net case management sub-agent spec (D-2026-11-17b).
 *
 * DATA ONLY. Names the tools Phil Cases may use; the nested loop receives only
 * those names out of the parent turn's membership- and access-gated pool
 * (see ../runSubAgent.ts). `specialist.case_desk` reaches the turn only when
 * `cases.card_grid` allows `case_desk` (`phil/lib/deps.ts`).
 *
 * Tools, and why each is here:
 *   reads       list_active_programs, get_program_detail (program intake rules,
 *               eligibility criteria, delivery phases, and operating tools;
 *               parent-retained), get_program_surface_activity (per-tool service
 *               and intake counts without raw PII, shared with Phil Programs),
 *               list_coordination_loops (inbound enquiries and step status),
 *               list_team_members (staff profile ids for follow-up assignment),
 *               list_open_work_items (staged work awaiting staff; parent-retained).
 *   specialists case_desk (`list_cases_needing_attention`, deterministic caseload
 *               triage with confidential-case filtering).
 *   staged      none.
 *   actions     member-task-assign, draft_volunteer_confirmation (stage-only).
 *
 * No `any`, no em dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import { CASES_DESCRIPTION, CASES_IDENTITY, CASES_TASK_RULES } from './prompt.ts';

/** Read capabilities Phil Cases may invoke, by world-model capability name. */
export const CASES_READS: readonly string[] = [
  'list_active_programs',
  'get_program_detail',
  'get_program_surface_activity',
  'list_coordination_loops',
  'list_team_members',
  'list_open_work_items',
];

/** Read-only specialist skills Phil Cases owns or shares, by contract name. */
export const CASES_SPECIALISTS: readonly string[] = ['case_desk'];

/** Governed stage-only action capabilities Phil Cases may propose. */
export const CASES_ACTIONS: readonly string[] = [
  'member-task-assign',
  'draft_volunteer_confirmation',
];

/** Six reads cover caseload triage, program lookup, detail, activity, and roster; one stage. */
export const CASES_BUDGET: SubAgentBudget = { reads: 6, actions: 1 };

/** Wall clock under the shared 40 s sub-agent cap. */
export const CASES_DEADLINE_MS = 30_000;

export const spec: SubAgentSpec = {
  id: 'cases',
  label: 'Phil Cases',
  toolName: 'delegate_to_cases',
  description: CASES_DESCRIPTION,
  identity: CASES_IDENTITY,
  taskRules: CASES_TASK_RULES,
  readCapabilities: [...CASES_READS],
  specialistSkills: [...CASES_SPECIALISTS],
  stagedSkills: [],
  actionCapabilities: [...CASES_ACTIONS],
  tier: 'balanced',
  budget: { ...CASES_BUDGET },
  deadlineMs: CASES_DEADLINE_MS,
  // Every caseload, intake, referral, or service answer rests on workspace records:
  // no read, no answer.
  requiresToolEvidence: true,
};
