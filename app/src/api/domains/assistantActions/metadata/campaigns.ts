/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/campaigns.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 *
 * Campaign edits route like `campaign-create` (`campaigns.publish`, the campaign
 * manager feature). Need writes take tier 2: live RLS on `campaign_needs` allows
 * only founder, executive director, admin, development director or the owner.
 */

import type { ClientToolMetaMap } from './types.ts';

export const CAMPAIGN_CLIENT_META: ClientToolMetaMap = {
  'campaign-update': {
    runs: 'client',
    capabilityKey: 'campaigns.publish',
    access: { featureCapability: 'feature:campaign_manager', maxRoleTier: 3 },
  },
  'campaign-archive': {
    runs: 'client',
    capabilityKey: 'campaigns.publish',
    access: { featureCapability: 'feature:campaign_manager', maxRoleTier: 3 },
  },
  'campaign-need-add': {
    runs: 'client',
    capabilityKey: 'campaigns.publish',
    access: { featureCapability: 'feature:campaign_manager', maxRoleTier: 2 },
  },
  'campaign-need-update': {
    runs: 'client',
    capabilityKey: 'campaigns.publish',
    access: { featureCapability: 'feature:campaign_manager', maxRoleTier: 2 },
  },
};
