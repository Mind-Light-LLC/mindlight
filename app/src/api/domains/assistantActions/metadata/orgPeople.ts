/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/orgPeople.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 *
 * Feature keys checked live on 2026-11-25 against `nonprofit_team_default_capabilities`.
 * Each tier floor mirrors the table's own update policy: `nonprofits` (owner or org
 * admin), `can_manage_nonprofit_team_member` (leadership), and member tasks (the
 * assigner or assignee, so staff).
 */

import type { ClientToolMetaMap } from './types.ts';

export const ORG_PEOPLE_CLIENT_META: ClientToolMetaMap = {
  org_profile_update: {
    runs: 'client',
    capabilityKey: 'settings.organization',
    access: { featureCapability: 'feature:settings_admin', maxRoleTier: 1 },
  },
  team_member_update: {
    runs: 'client',
    capabilityKey: 'team.members.manage',
    access: { featureCapability: 'feature:team_management', maxRoleTier: 1 },
  },
  member_task_update: {
    runs: 'client',
    capabilityKey: 'operations.routing',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  org_record_export: {
    runs: 'client',
    capabilityKey: 'settings.organization',
    access: { featureCapability: 'feature:settings_admin', maxRoleTier: 1 },
  },
  org_identity_compliance_stage: {
    runs: 'client',
    capabilityKey: 'settings.organization',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 2 },
  },
};
