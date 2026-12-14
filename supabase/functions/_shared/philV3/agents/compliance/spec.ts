/**
 * Phil Compliance: the sub-agent spec (Edge / Deno runtime).
 *
 * The compliance hand-off for the one Phil people talk to (decision, Dishant,
 * 2026-09-22). READ ONLY: it names read verbs and no action capability, so the
 * nested loop can report what the records and the compliance engine say and can
 * never stage a change. Like every spec it grants nothing; the runner gives the
 * nested loop only the tools named here that the parent turn already holds.
 *
 * The core of the tool list is `get_compliance_posture` (CA-011), the engine's
 * derived verdicts. The rest cover what a compliance question also touches:
 * the public trust profile and its signed claims, the funds on the books with
 * their restriction class, and where restricted grant money is allocated.
 *
 * `COMPLIANCE_BUDGET` and `COMPLIANCE_DEADLINE_MS` are RATIONS sized to what a
 * nested loop costs today; registered in scripts/audit/shim_registry.json as
 * `subagent-compliance-budget`. No `any`, no em dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import { COMPLIANCE_DESCRIPTION, COMPLIANCE_IDENTITY, COMPLIANCE_TASK_RULES } from './prompt.ts';

/** The read verbs Phil Compliance may use, by capability name. No writes. */
export const COMPLIANCE_READS: readonly string[] = [
  'get_compliance_posture',
  'get_verification_status',
  'list_verification_attestations',
  'list_funds',
  'list_grant_allocations',
];

/**
 * Five reads covers the posture plus one follow-up per neighbouring read; no
 * stages, because this agent is read only.
 */
export const COMPLIANCE_BUDGET: SubAgentBudget = { reads: 5, actions: 0 };

/** Wall clock for one delegation, under the shared 40 s cap. */
export const COMPLIANCE_DEADLINE_MS = 30_000;

export const spec: SubAgentSpec = {
  id: 'compliance',
  label: 'Phil Compliance',
  toolName: 'delegate_to_compliance',
  description: COMPLIANCE_DESCRIPTION,
  identity: COMPLIANCE_IDENTITY,
  taskRules: COMPLIANCE_TASK_RULES,
  readCapabilities: [...COMPLIANCE_READS],
  specialistSkills: [],
  stagedSkills: [],
  actionCapabilities: [],
  tier: 'balanced',
  budget: COMPLIANCE_BUDGET,
  deadlineMs: COMPLIANCE_DEADLINE_MS,
  // Every answer is a verdict or a figure from the records: no read, no answer.
  requiresToolEvidence: true,
};
