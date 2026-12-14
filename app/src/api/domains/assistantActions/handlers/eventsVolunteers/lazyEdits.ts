/**
 * Eager stubs for the Events and volunteers Phil edits. Each stub loads the
 * real handler (`edits.ts`) on first call, so the edit code, its tenant runner
 * and its client reads stay out of eager `api.js`. Same pattern as
 * `src/api/domains/integrations.ts`.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler } from '../../../assistantActionsTypes';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edits = () => import('./edits');

/** A stub for one edit tool; it refuses if the loaded module has no such handler. */
export function lazyEdit(name: string): AssistantActionHandler {
  return async (payload, nonprofitId) => {
    const handler = (await edits()).EDIT_HANDLERS[name];
    if (!handler) return { success: false, data: null, message: 'This change has no handler.' };
    return handler(payload, nonprofitId);
  };
}

/** Event and auction edit tools, as `eventHandlers` entries. */
export const lazyEventEditHandlers: Record<string, AssistantActionHandler> = {
  set_event_public_visibility: lazyEdit('set_event_public_visibility'),
  event_ticket_check_in: lazyEdit('event_ticket_check_in'),
  auction_item_add: lazyEdit('auction_item_add'),
  auction_item_update: lazyEdit('auction_item_update'),
  auction_item_archive: lazyEdit('auction_item_archive'),
};

/** Volunteer edit tools, as `volunteerHandlers` entries. */
export const lazyVolunteerEditHandlers: Record<string, AssistantActionHandler> = {
  volunteer_attendance_set: lazyEdit('volunteer_attendance_set'),
};
