/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/donors.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 *
 * Every donor edit tool runs on the client after approval (PHIL-EDIT-DONORS).
 * Access mirrors the tables' RLS and the existing `donor-add`:
 *   - gifts, soft credits and pledges touch money records, so they need
 *     `feature:financial_command_center` and a tier-2 seat (donations RLS);
 *   - households, members, automation rules, interactions and follow-ups are
 *     member-of-tenant tables, so `feature:core_dashboard` at staff tier 4.
 */

import type { ClientToolMetaMap } from './types.ts';

// Access is written out per entry: the Edge contract test reads this file as text.
export const DONOR_CLIENT_META: ClientToolMetaMap = {
  update_donor_gift: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  create_donor_household: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  update_donor_household: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  add_household_member: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  update_household_member: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  add_soft_credit: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  update_soft_credit: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  create_donor_pledge: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  record_pledge_installment: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  cancel_donor_pledge: {
    runs: 'client',
    capabilityKey: 'donors.record',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  set_donor_automation_active: {
    runs: 'client',
    capabilityKey: 'donors.outreach',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  log_donor_interaction: {
    runs: 'client',
    capabilityKey: 'donors.outreach',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  create_donor_follow_up: {
    runs: 'client',
    capabilityKey: 'donors.outreach',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
};
