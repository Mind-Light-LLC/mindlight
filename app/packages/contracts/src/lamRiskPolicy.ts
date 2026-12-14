/**
 * Canonical LAM risk policy contract shared across the web application and Deno
 * Edge functions.
 *
 * Defines pre-F3 client and Edge mutating action lists, connector write pattern,
 * risk ordering, and factory resolver so Web and Edge inject their post-F3
 * runtime metadata sets without duplicating risk policy logic. No any.
 */

import type { LamActionKind, LamRiskClass } from './lamSchema.ts';

export type { LamRiskClass } from './lamSchema.ts';

/** Pre-F3 client assistantActions write names requiring commits_on_approve. */
export const LAM_PRE_F3_CLIENT_WRITE_ACTIONS: readonly string[] = [
  'event-create',
  'donor-add',
  'grant-create',
  'grant-save-to-workspace',
  'campaign-create',
  'program-create',
  'program-surface-edit',
  'program-artifact-approve',
  'program-artifact-publish',
  'team-invite',
  'member-task-assign',
  'volunteer-opportunity-create',
  'sid-expense-intake',
  'sid-vendor-add',
  'sid-overhead-setup',
  'create-application-folder',
  'generate-loi-docx',
  'letter-send',
  'stewardship-send',
  'mailer-send',
] as const;

/** Pre-F3 Edge-staged mutating action names requiring commits_on_approve. */
export const LAM_PRE_F3_EDGE_WRITE_ACTIONS: readonly string[] = [
  'record_awarded_grant',
  'propose_grant_allocation',
  'grant_outcome',
  'grant_approve',
  'grant_approval',
  'grant_submit',
  'stage_expense_category',
  'expense_categorize',
  'payroll_allocate',
  'transaction_match',
  'set_public_context_enabled',
  'set_campaign_map_visibility',
  'set_program_public_visibility',
  'stage_mission_seed',
  'stage_mission_edit',
  'mission_seed',
  'mission_edit',
  'skill_builder',
  'stage_monitor_commit',
  'retire_monitor_commit',
] as const;

/** Combined pre-F3 write set shared across runtimes. */
export const LAM_PRE_F3_WRITE_ACTIONS: ReadonlySet<string> = new Set([
  ...LAM_PRE_F3_CLIENT_WRITE_ACTIONS,
  ...LAM_PRE_F3_EDGE_WRITE_ACTIONS,
]);

/** Provider connector write naming pattern that always requires commits_on_approve. */
export const LAM_CONNECTOR_WRITE_ACTION_RE =
  /^(?:create_constituent|record_gift|create_opportunity|create_bill)_in_[a-z0-9_]+$/;

export const LAM_RISK_RANK: Readonly<Record<LamRiskClass, number>> = {
  read_only: 0,
  draft: 1,
  commits_on_approve: 2,
};

/**
 * Build a deterministic expected-risk resolver seeded with LAM_PRE_F3_WRITE_ACTIONS
 * plus any post-F3 write names declared by the host runtime.
 */
export function createExpectedRiskResolver(
  extraWriteActions?: Iterable<string>,
): (actionKind: LamActionKind, target: string) => LamRiskClass {
  const writeSet = new Set<string>(LAM_PRE_F3_WRITE_ACTIONS);
  if (extraWriteActions) {
    for (const actionName of extraWriteActions) {
      writeSet.add(actionName);
    }
  }
  return (actionKind: LamActionKind, target: string): LamRiskClass => {
    if (actionKind === 'fetch_context' || actionKind === 'navigate') return 'read_only';
    if (actionKind === 'open_modal' || actionKind === 'form_patch') return 'draft';
    if (actionKind === 'assistant_action') {
      const trimmed = target.trim();
      return writeSet.has(trimmed) || LAM_CONNECTOR_WRITE_ACTION_RE.test(trimmed)
        ? 'commits_on_approve'
        : 'draft';
    }
    return 'draft';
  };
}

/** Baseline expected-risk resolver over the canonical pre-F3 write set. */
export const expectedPreF3RiskForTaskAction: (
  actionKind: LamActionKind,
  target: string,
) => LamRiskClass = createExpectedRiskResolver();

/** True if declared is at least as strict as required (never weaker). */
export function riskIsAcceptable(declared: LamRiskClass, required: LamRiskClass): boolean {
  return LAM_RISK_RANK[declared] >= LAM_RISK_RANK[required];
}
