import { describe, expect, it } from 'vitest';
import { PHIL_SURFACE_WRITES } from './philManifest.generated';
import {
  buildPhilReversibilityTable,
  idsInTier,
  PHIL_REVERSIBILITY_TIER_COPY,
  tierForWrite,
} from './philReversibilityTiers';

/**
 * The declaration is pinned AGAINST the manifest so the two cannot drift.
 *
 * The ledger set is asserted by name on purpose: when a new money or PII verb
 * lands in the manifest, this list has to be updated deliberately, and a verb
 * the structural rule would classify as a draft (a new grants surface, a new
 * finance section named differently) shows up here as a failure rather than as
 * a quietly wrong table in Settings.
 */
const LEDGER_TODAY = [
  // Connector writes (T451, 2026-09-23): a record pushed out to the org's own CRM
  // or books. Donor records and a vendor bill are people and money, so ledger.
  'add_household_member',
  'add_soft_credit',
  'budget_create_or_approve',
  'cancel_donor_pledge',
  'create_bill_in_quickbooks',
  'create_constituent_in_bloomerang',
  'create_constituent_in_salesforce',
  'create_donor_follow_up',
  'create_donor_household',
  'create_donor_pledge',
  'create_opportunity_in_salesforce',
  'donor-add',
  'expense_categorize',
  'expense_request_approve',
  'expense_request_create',
  'expense_request_reject',
  'financial_goal_cancel',
  'grant_allocation_upsert',
  'grant_outcome',
  'log_donor_interaction',
  'payroll_allocate',
  'propose_grant_allocation',
  'record_awarded_grant',
  'record_gift_in_bloomerang',
  'record_pledge_installment',
  'set_donor_automation_active',
  'sid-expense-intake',
  'sid-overhead-setup',
  'sid-vendor-add',
  'transaction_match',
  'transaction_update',
  'update_donor_gift',
  'update_donor_household',
  'update_household_member',
  'update_soft_credit',
  'vendor_create',
  'vendor_invoice_approve',
  'vendor_invoice_create',
  'vendor_invoice_mark_paid',
  'vendor_invoice_update',
  'vendor_update',
];

describe('philReversibilityTiers', () => {
  const table = buildPhilReversibilityTable();

  it('classifies every manifest write exactly once', () => {
    const writeIds = Object.keys(PHIL_SURFACE_WRITES).sort();
    const classified = table
      .filter((entry) => entry.tier !== 'read')
      .map((entry) => entry.id)
      .sort();
    expect(classified).toEqual(writeIds);
  });

  it('pins the ledger tier (money and people) by name', () => {
    expect(idsInTier(table, 'ledger')).toEqual(LEDGER_TODAY);
  });

  it('puts every level-none write in the never tier and nothing else there', () => {
    const none = Object.entries(PHIL_SURFACE_WRITES)
      .filter(([, write]) => write.level === 'none')
      .map(([id]) => id)
      .sort();
    expect(idsInTier(table, 'never')).toEqual(none);
    for (const entry of table.filter((e) => e.tier === 'never')) {
      expect(entry.level).toBe('none');
    }
  });

  it('marks the staged commit kinds and the operating-loop writes the brief named', () => {
    const byId = new Map(table.map((entry) => [entry.id, entry]));
    expect(byId.get('mission_edit')?.tier).toBe('draft');
    expect(byId.get('event-create')?.tier).toBe('draft');
    expect(byId.get('expense_categorize')?.tier).toBe('ledger');
    expect(byId.get('propose_grant_allocation')?.tier).toBe('ledger');
    expect(byId.get('grant_outcome')?.tier).toBe('ledger');
    expect(byId.get('list_awarded_grants')?.tier).toBe('read');
    expect(byId.get('settings_billing_change')?.tier).toBe('never');
  });

  it('reads are free: every workspace read capability and read_only skill, none twice', () => {
    const reads = idsInTier(table, 'read');
    expect(reads.length).toBeGreaterThan(30);
    expect(new Set(reads).size).toBe(reads.length);
    expect(reads).toContain('get_burn_summary');
    expect(reads).toContain('grant_review');
  });

  it('tierForWrite is structural: finance and donor surfaces are ledger, others draft', () => {
    expect(tierForWrite('anything', 'confirm', 'financials:spending')).toBe('ledger');
    expect(tierForWrite('anything', 'approve', 'donors:directory')).toBe('ledger');
    expect(tierForWrite('anything', 'approve', 'events')).toBe('draft');
    expect(tierForWrite('anything', 'none', 'financials:spending')).toBe('never');
  });

  it('carries a sentence for every tier and no em dash', () => {
    for (const copy of Object.values(PHIL_REVERSIBILITY_TIER_COPY)) {
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.sentence).not.toMatch(/—/);
    }
  });
});
