/**
 * All allowed `assistant_action` target names in the client LAM validator.
 *
 * Mirrors `supabase/functions/_shared/lam/assistantActionAllowlist.ts` so
 * client-side validation (`validateTaskAction`) and Edge LAM validation stay
 * 100% synchronized across both client `assistantActions` handlers and
 * Edge-staged capabilities.
 *
 * The literal list is the pre-F3 set. A Phil tool declared after cell F3 joins
 * from its client metadata (`src/api/domains/assistantActions/metadata/<area>.ts`),
 * and the Deno test `philv3-tool-lists.test.ts` holds both sets equal (it reads
 * this file and the metadata files as text).
 *
 * No `any`. No dashes.
 */
import { declaredClientToolNames } from '../../../../api/domains/assistantActions/metadata/mod';

const PRE_F3_ASSISTANT_ACTION_NAMES = [
  // Client assistantActions handlers (kebab-case)
  'campaign-create',
  'campaign-list',
  'campaign-progress',
  'create-application-folder',
  'donor-add',
  'donor-giving-trends',
  'donor-list',
  'event-create',
  'event-list',
  'event-list-rsvps',
  'financial-budget',
  'financial-funds',
  'financial-transactions',
  'generate-loi-docx',
  'grant-create',
  'grant-draft-proposal',
  'grant-list',
  'grant-save-to-workspace',
  'member-task-assign',
  'program-artifact-approve',
  'program-artifact-publish',
  'program-create',
  'program-list',
  'sid-expense-intake',
  'sid-overhead-setup',
  'sid-vendor-add',
  'team-chart',
  'team-invite',
  'team-list',
  'volunteer-opportunity-create',
  // Grants staged capabilities & drafts
  'record_awarded_grant',
  'propose_grant_allocation',
  'grant_outcome',
  'grant_draft',
  'grant_approve',
  'grant_approval',
  'grant_submit',
  'draft_loi',
  'draft_grant_application',
  // Finance staged capabilities
  'stage_expense_category',
  'expense_categorize',
  'payroll_allocate',
  'transaction_match',
  // Donation management & stewardship capabilities
  'draft_stewardship_message',
  'draft_appeal',
  'prepare_giving_link',
  // Programs, Campaigns, Public Visibility, Mission, Monitors & Connectors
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
  'stage_widget_create',
  'connect_integration',
  'draft_volunteer_confirmation',
  // Declared provider connector write capabilities
  'create_constituent_in_salesforce',
  'create_opportunity_in_salesforce',
  'create_bill_in_quickbooks',
  'create_constituent_in_bloomerang',
  'record_gift_in_bloomerang',
];

export const LAM_ASSISTANT_ACTION_NAMES: ReadonlySet<string> = new Set([
  ...PRE_F3_ASSISTANT_ACTION_NAMES,
  ...declaredClientToolNames(),
]);

export const CONNECTOR_WRITE_ACTION_RE =
  /^(?:create_constituent|record_gift|create_opportunity|create_bill)_in_[a-z0-9_]+$/;

export function hasAssistantActionHandler(name: string): boolean {
  const trimmed = name.trim();
  return LAM_ASSISTANT_ACTION_NAMES.has(trimmed) || CONNECTOR_WRITE_ACTION_RE.test(trimmed);
}
