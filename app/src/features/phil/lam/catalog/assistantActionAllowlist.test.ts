import { describe, expect, it } from 'vitest';
import { CONNECTOR_WRITE_ACTION_RE, hasAssistantActionHandler } from './assistantActionAllowlist';

describe('assistantActionAllowlist', () => {
  it('accepts client assistantActions kebab-case handlers', () => {
    const clientActions = [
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
    ];

    for (const action of clientActions) {
      expect(hasAssistantActionHandler(action), action).toBe(true);
    }
  });

  it('accepts Edge-staged capabilities including monitor stage and retire actions', () => {
    const stagedCapabilities = [
      'record_awarded_grant',
      'propose_grant_allocation',
      'grant_outcome',
      'grant_draft',
      'grant_approve',
      'grant_approval',
      'grant_submit',
      'draft_loi',
      'draft_grant_application',
      'stage_expense_category',
      'expense_categorize',
      'payroll_allocate',
      'transaction_match',
      'draft_stewardship_message',
      'draft_appeal',
      'prepare_giving_link',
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
      'fund_upsert',
      'org_financial_snapshot_stage',
      'org_identity_compliance_stage',
      'vendor_invoice_create',
      'create_donor_pledge',
    ];

    for (const action of stagedCapabilities) {
      expect(hasAssistantActionHandler(action), action).toBe(true);
    }
  });

  it('accepts declared and dynamic provider connector write capabilities', () => {
    const connectorWrites = [
      'create_constituent_in_salesforce',
      'create_opportunity_in_salesforce',
      'create_bill_in_quickbooks',
      'create_constituent_in_bloomerang',
      'record_gift_in_bloomerang',
      'create_constituent_in_hubspot',
      'record_gift_in_neon_crm_v2',
      'create_opportunity_in_blackbaud',
      'create_bill_in_xero',
    ];

    for (const action of connectorWrites) {
      expect(CONNECTOR_WRITE_ACTION_RE.test(action), action).toBe(true);
      expect(hasAssistantActionHandler(action), action).toBe(true);
    }
  });

  it('trims surrounding whitespace for both static and connector write actions', () => {
    expect(hasAssistantActionHandler('  stage_monitor_commit  ')).toBe(true);
    expect(hasAssistantActionHandler('\nretire_monitor_commit\t')).toBe(true);
    expect(hasAssistantActionHandler(' stage_widget_create ')).toBe(true);
    expect(hasAssistantActionHandler('  record_gift_in_custom_provider  ')).toBe(true);
  });

  it('rejects empty, unknown, case-mismatched, and malformed action targets', () => {
    const invalidActions = [
      '',
      '   ',
      'unknown-action',
      'delete_monitor_commit',
      'STAGE_MONITOR_COMMIT',
      'retire-monitor-commit',
      'stage-widget-create',
      'STAGE_WIDGET_CREATE',
      'delete_constituent_in_salesforce',
      'create_constituent_in_',
      'create_constituent_in_BadCase',
      'create_constituent_in_kebab-provider',
      'create_constituent_salesforce',
    ];

    for (const action of invalidActions) {
      expect(CONNECTOR_WRITE_ACTION_RE.test(action.trim()), action).toBe(false);
      expect(hasAssistantActionHandler(action), action).toBe(false);
    }
  });
});
