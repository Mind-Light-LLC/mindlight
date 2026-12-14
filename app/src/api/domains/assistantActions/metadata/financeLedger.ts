/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/financeLedger.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 */

import type { ClientToolMetaMap } from './types.ts';

// All route to the existing finance approver key; the RLS behind them needs
// financial_command_center, and staff below tier 2 do not record finances.
export const FINANCE_LEDGER_CLIENT_META: ClientToolMetaMap = {
  transaction_update: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  financial_goal_cancel: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  grant_allocation_upsert: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  budget_create_or_approve: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  fund_upsert: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  org_financial_snapshot_stage: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
};
