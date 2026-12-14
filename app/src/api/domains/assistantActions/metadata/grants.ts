/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/grants.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 *
 * Grants edits (area cell PHIL-EDIT-GRANTS): every one runs on the client after
 * approval (`handlers/grantsEdit.ts`). `feature:grant_orchestrator` mirrors the
 * RLS policy on `nonprofit_grant_applications`; `maxRoleTier` equals the
 * declaration's `stageTier`. The awarded amount is a statement about funds, so
 * `grant_application_update` needs tier 2; milestones are staff work, tier 4.
 * `grant_budget_rebalance` (cell T9) runs in `handlers/grantsBudgetRebalance.ts`
 * and needs tier 3, its staging floor.
 */

import type { ClientToolMetaMap } from './types.ts';

// Literal entries: the Edge tool-list parity test reads this file as text.
export const GRANTS_CLIENT_META: ClientToolMetaMap = {
  grant_application_set_status: {
    runs: 'client',
    capabilityKey: 'grants.submission',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  },
  grant_application_set_deadline: {
    runs: 'client',
    capabilityKey: 'grants.submission',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  },
  grant_application_set_owner: {
    runs: 'client',
    capabilityKey: 'grants.submission',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  },
  grant_application_update: {
    runs: 'client',
    capabilityKey: 'grants.submission',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 2 },
  },
  grant_milestone_update: {
    runs: 'client',
    capabilityKey: 'grants.application',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 4 },
  },
  grant_milestone_add: {
    runs: 'client',
    capabilityKey: 'grants.application',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 4 },
  },
  grant_budget_rebalance: {
    runs: 'client',
    capabilityKey: 'grants.application',
    access: { featureCapability: 'feature:grant_orchestrator', maxRoleTier: 3 },
  },
};
