/**
 * Client metadata for the tools declared in `supabase/functions/_shared/lam/tools/eventsVolunteers.ts`
 * after cell F3. One entry per tool, keyed by the tool name; see `types.ts`.
 */

import type { ClientToolMetaMap } from './types.ts';

// Same routing key and access floor as `event-create` and `volunteer-opportunity-create`;
// volunteer attendance needs `feature:volunteer_management`, as the live UPDATE policy does.
export const EVENT_VOLUNTEER_CLIENT_META: ClientToolMetaMap = {
  set_event_public_visibility: {
    runs: 'client',
    capabilityKey: 'events.publish',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  event_ticket_check_in: {
    runs: 'client',
    capabilityKey: 'events.publish',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  volunteer_attendance_set: {
    runs: 'client',
    capabilityKey: 'volunteers.intake',
    access: { featureCapability: 'feature:volunteer_management', maxRoleTier: 4 },
  },
  auction_item_update: {
    runs: 'client',
    capabilityKey: 'events.publish',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  auction_item_add: {
    runs: 'client',
    capabilityKey: 'events.publish',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
  auction_item_archive: {
    runs: 'client',
    capabilityKey: 'events.publish',
    access: { featureCapability: 'feature:core_dashboard', maxRoleTier: 4 },
  },
};
