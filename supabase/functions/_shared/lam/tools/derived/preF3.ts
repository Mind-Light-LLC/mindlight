/**
 * The tools declared before cell F3 (release 299eb8e38).
 *
 * Their allowlist, risk, staging tier, pack and write-gate entries already sit
 * in the hand lists, verbatim and in their original order, so F3 changes no
 * behavior for them. Every tool declared AFTER F3 is outside this set and
 * derives those entries from its own `PhilToolDecl` fields instead.
 *
 * Frozen: never add a name here. Moving one of these tools onto its decl
 * fields is its own cell (delete the name here and its hand-list entries in
 * the same change). No `any`, no em dashes.
 */

// prettier-ignore
export const PRE_F3_TOOL_NAMES: ReadonlySet<string> = new Set([
  // grants
  'grant-create', 'grant-save-to-workspace', 'record_awarded_grant', 'propose_grant_allocation',
  'grant_outcome', 'grant_draft', 'grant-draft-proposal', 'draft_loi', 'draft_grant_application',
  'create-application-folder', 'generate-loi-docx',
  // finance ledger and bills
  'sid-overhead-setup', 'stage_expense_category', 'expense_categorize', 'payroll_allocate',
  'transaction_match', 'sid-expense-intake', 'sid-vendor-add',
  // donors
  'donor-add', 'prepare_giving_link', 'draft_stewardship_message', 'draft_appeal',
  // programs
  'program-create', 'set_program_public_visibility', 'program-artifact-approve',
  'program-artifact-publish',
  // campaigns
  'campaign-create', 'set_campaign_map_visibility',
  // events and volunteers
  'draft_volunteer_confirmation', 'volunteer-opportunity-create', 'event-create',
  // organization and people
  'team-invite', 'member-task-assign', 'set_public_context_enabled', 'stage_mission_seed',
  'stage_mission_edit', 'mission_seed',
  // platform
  'mission_edit', 'connect_integration', 'skill_builder', 'stage_monitor_commit',
  'retire_monitor_commit',
]);
