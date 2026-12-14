import { describe, expect, it } from 'vitest';
import { DONOR_CLIENT_META } from './donors';

/**
 * Client metadata for the donor edit tools (PHIL-EDIT-DONORS). Every tool runs
 * on the client after approval, carries an approval route and an access floor,
 * and the money-record tools need the financial seat that donations RLS needs.
 */

const MONEY_RECORD = [
  'update_donor_gift',
  'add_soft_credit',
  'update_soft_credit',
  'create_donor_pledge',
  'record_pledge_installment',
  'cancel_donor_pledge',
];
const RELATIONSHIP = [
  'create_donor_household',
  'update_donor_household',
  'add_household_member',
  'update_household_member',
  'set_donor_automation_active',
  'log_donor_interaction',
  'create_donor_follow_up',
];

describe('donor client metadata', () => {
  it('maps exactly the thirteen donor tools, each a gated client tool', () => {
    expect(Object.keys(DONOR_CLIENT_META).sort()).toEqual(
      [...MONEY_RECORD, ...RELATIONSHIP].sort(),
    );
    for (const [name, meta] of Object.entries(DONOR_CLIENT_META)) {
      expect(meta.runs, name).toBe('client');
      expect(meta.risk, name).toBeUndefined();
      expect(meta.capabilityKey, name).toMatch(/^donors\./);
      expect(meta.access, name).toBeDefined();
    }
  });

  it('puts money records behind the financial seat at tier 2', () => {
    for (const name of MONEY_RECORD) {
      expect(DONOR_CLIENT_META[name].access).toEqual({
        featureCapability: 'feature:financial_command_center',
        maxRoleTier: 2,
      });
    }
  });

  it('lets any staff member stage the relationship tools', () => {
    for (const name of RELATIONSHIP) {
      expect(DONOR_CLIENT_META[name].access).toEqual({
        featureCapability: 'feature:core_dashboard',
        maxRoleTier: 4,
      });
    }
  });
});
