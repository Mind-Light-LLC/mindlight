/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/programs.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 *
 * Program tools follow `program-create` (`programs.delivery`, `feature:impact_crm`);
 * budget lines follow the Finance writes (`financials.expenses`,
 * `feature:financial_command_center`). `maxRoleTier` equals the declaration's `stageTier`.
 */

import type { ClientToolMetaMap } from './types.ts';

export const PROGRAM_CLIENT_META: ClientToolMetaMap = {
  program_update: {
    runs: 'client',
    capabilityKey: 'programs.delivery',
    access: { featureCapability: 'feature:impact_crm', maxRoleTier: 2 },
  },
  program_set_status: {
    runs: 'client',
    capabilityKey: 'programs.delivery',
    access: { featureCapability: 'feature:impact_crm', maxRoleTier: 2 },
  },
  program_enroll_person: {
    runs: 'client',
    capabilityKey: 'programs.delivery',
    access: { featureCapability: 'feature:impact_crm', maxRoleTier: 4 },
  },
  program_record_service: {
    runs: 'client',
    capabilityKey: 'programs.delivery',
    access: { featureCapability: 'feature:impact_crm', maxRoleTier: 4 },
  },
  program_budget_line_add: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
  program_budget_line_update: {
    runs: 'client',
    capabilityKey: 'financials.expenses',
    access: { featureCapability: 'feature:financial_command_center', maxRoleTier: 2 },
  },
};
