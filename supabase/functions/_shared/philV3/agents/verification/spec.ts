/**
 * Phil Verification: the eligibility and proof-review sub-agent spec (D-2026-11-17b).
 *
 * READ ONLY. Names only read capabilities and the read-only `case_desk`
 * specialist (`list_cases_needing_attention`, whose `"verification queue"` view
 * folds pending and expiring household eligibility proofs), so the nested loop
 * can inspect verification queues, program rule packs, trust signals, signed
 * attestations, and derived posture without ever approving a proof or mutating a
 * row.
 *
 * Tools, and why each is here:
 *   reads       get_verification_status (trust tier and facets; row-citable),
 *               list_verification_attestations (active signed claims and expiry),
 *               get_compliance_posture (engine-derived verification and governance
 *               verdicts, shared with Compliance and Board),
 *               list_active_programs, get_program_detail (program eligibility
 *               thresholds and required items; parent-retained),
 *               list_open_work_items (pending approvals; parent-retained).
 *   specialists case_desk (`list_cases_needing_attention`, shared with Cases and
 *               Disbursements; surfaces pending and expiring eligibility proofs).
 *   staged      none.
 *   actions     none (read-only; named staff approve proofs on the surface).
 *
 * No `any`, no em dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import {
  VERIFICATION_DESCRIPTION,
  VERIFICATION_IDENTITY,
  VERIFICATION_TASK_RULES,
} from './prompt.ts';

/** Read capabilities Phil Verification may invoke, by world-model capability name. */
export const VERIFICATION_READS: readonly string[] = [
  'get_verification_status',
  'list_verification_attestations',
  'get_compliance_posture',
  'list_active_programs',
  'get_program_detail',
  'list_open_work_items',
];

/** Read-only specialist skills Phil Verification shares, by contract name. */
export const VERIFICATION_SPECIALISTS: readonly string[] = ['case_desk'];

/** Five reads cover the verification queue, program detail, trust status, and attestations. */
export const VERIFICATION_BUDGET: SubAgentBudget = { reads: 5, actions: 0 };

/** Wall clock under the shared 40 s sub-agent cap. */
export const VERIFICATION_DEADLINE_MS = 30_000;

export const spec: SubAgentSpec = {
  id: 'verification',
  label: 'Phil Verification',
  toolName: 'delegate_to_verification',
  description: VERIFICATION_DESCRIPTION,
  identity: VERIFICATION_IDENTITY,
  taskRules: VERIFICATION_TASK_RULES,
  readCapabilities: [...VERIFICATION_READS],
  specialistSkills: [...VERIFICATION_SPECIALISTS],
  stagedSkills: [],
  actionCapabilities: [],
  tier: 'balanced',
  budget: { ...VERIFICATION_BUDGET },
  deadlineMs: VERIFICATION_DEADLINE_MS,
  // Every eligibility or verification claim must rest on a read in this turn:
  // no read, no answer.
  requiresToolEvidence: true,
};
