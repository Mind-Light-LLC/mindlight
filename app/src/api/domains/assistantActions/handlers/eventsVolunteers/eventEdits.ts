/**
 * Approved Phil edits to events: public visibility and ticket check-in (area
 * cell PHIL-EDIT-EVENTS-VOLUNTEERS). Each runs through `runTenantEdit`, so it
 * writes only after approval, only inside the caller's organization, and never
 * on a stale approval. Columns verified live in the cell's schema attestation.
 *
 * RSVP check-in is deliberately absent: the live `event_rsvps` UPDATE policy
 * only lets a guest change their own row, so staff cannot do it by hand either.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { rowClient, runTenantEdit } from './tenantEdit';

const setEventPublicVisibility: AssistantActionHandler = (payload, nonprofitId) =>
  runTenantEdit(
    {
      table: 'nonprofit_events',
      idKey: 'event_id',
      columns: { is_public: 'is_public' },
      noun: 'event',
      patch: (p) =>
        typeof p.is_public === 'boolean'
          ? { is_public: p.is_public }
          : 'Should the event be public or private?',
      done: () =>
        payload.is_public === true
          ? 'The event is now public.'
          : 'The event is now private to your team.',
    },
    payload,
    nonprofitId,
  );

const eventTicketCheckIn: AssistantActionHandler = (payload, nonprofitId) =>
  runTenantEdit(
    {
      table: 'event_tickets',
      idKey: 'ticket_id',
      columns: { checked_in: 'check_in_status' },
      noun: 'ticket',
      patch: async (p) => {
        if (p.checked_in === false) {
          return { check_in_status: 'not_checked_in', checked_in_at: null, checked_in_by: null };
        }
        if (p.checked_in !== true) return 'Should I check this guest in or undo the check-in?';
        const auth = await rowClient().auth.getUser();
        return {
          check_in_status: 'checked_in',
          checked_in_at: new Date().toISOString(),
          checked_in_by: auth.data.user?.id ?? null,
        };
      },
      done: () =>
        payload.checked_in === true ? 'The guest is checked in.' : 'The check-in was removed.',
    },
    payload,
    nonprofitId,
  );

export const eventEditHandlers: Record<string, AssistantActionHandler> = {
  set_event_public_visibility: setEventPublicVisibility,
  event_ticket_check_in: eventTicketCheckIn,
};
