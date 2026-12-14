/**
 * Phil Grants: the sub-agent spec (Dishant, 2026-09-22).
 *
 * DATA ONLY. It names the tools Phil Grants may use; the nested loop receives
 * only those names out of what the parent turn already holds, so this file can
 * narrow Phil Grants but never widen it past the parent's autonomy leash.
 *
 * Tools, and why each is here:
 *   reads       list_grant_applications (the pipeline the Grants board shows;
 *               `list_open_grants` is deliberately absent, it reads a table that
 *               has held zero rows on production), list_awarded_grants,
 *               list_grant_allocations, list_active_programs and
 *               get_program_detail (what a grant pays for), list_open_work_items
 *               (what is already waiting on the person).
 *   specialists grant_search, grant_live_scan, grant_draft, grant_review,
 *               loi_draft (read-only / generative; run(), never commit()).
 *   actions     record_awarded_grant, propose_grant_allocation (stage only).
 *   staged      none. grant_submit and grant_outcome stay routed-only until
 *               their blast radius earns a wrap (stagedSpecialistTools.ts).
 *
 * The budget and deadline are RATIONS, registered in
 * scripts/audit/shim_registry.json as `phil-grants-agent-budget`.
 * No `any`, no em dashes.
 */

import type { SubAgentSpec } from '../types.ts';
import { GRANTS_DESCRIPTION, GRANTS_IDENTITY, GRANTS_TASK_RULES } from './prompt.ts';

/**
 * Six reads: enough for the pipeline, awards, allocations, one program lookup
 * and one specialist call, with one to spare. One stage: a grants turn records
 * or allocates one thing, and the collector keeps one staged action per turn.
 */
const GRANTS_BUDGET = { reads: 6, actions: 1 } as const;

/**
 * The full sub-agent cap. A live funder scan alone takes about thirty seconds,
 * so anything shorter would cut the one job only this agent can do.
 */
const GRANTS_DEADLINE_MS = 40_000;

export const spec: SubAgentSpec = {
  id: 'grants',
  label: 'Phil Grants',
  toolName: 'delegate_to_grants',
  description: GRANTS_DESCRIPTION,
  identity: GRANTS_IDENTITY,
  taskRules: GRANTS_TASK_RULES,
  readCapabilities: [
    'list_grant_applications',
    'list_awarded_grants',
    'list_grant_allocations',
    'list_active_programs',
    'get_program_detail',
    'list_open_work_items',
  ],
  specialistSkills: ['grant_search', 'grant_live_scan', 'grant_draft', 'grant_review', 'loi_draft'],
  stagedSkills: [],
  actionCapabilities: ['record_awarded_grant', 'propose_grant_allocation'],
  tier: 'balanced',
  budget: { ...GRANTS_BUDGET },
  deadlineMs: GRANTS_DEADLINE_MS,
};
