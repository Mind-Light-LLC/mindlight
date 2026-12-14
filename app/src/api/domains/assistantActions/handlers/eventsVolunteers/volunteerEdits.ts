/**
 * Approved Phil edit to volunteer attendance (area cell
 * PHIL-EDIT-EVENTS-VOLUNTEERS): the same write the Volunteers page makes with
 * `volunteerSignupsApi.setStatus`, run through `runTenantEdit` so it writes only
 * after approval, only inside the caller's organization, and never on a stale
 * approval. The live UPDATE policy additionally requires the approver to hold
 * `feature:volunteer_management` and refuses a staff member's own signup; a
 * refused update comes back as zero rows and is reported, not hidden.
 *
 * Logging volunteer hours is deliberately absent: the live `volunteer_hours`
 * INSERT policy only lets a person log their own hours.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { runTenantEdit } from './tenantEdit';

/** `volunteer_signups_status_check` values staff may set; `withdrawn` is the volunteer's own. */
const STAFF_STATUSES = ['attended', 'no_show', 'committed'] as const;
type StaffStatus = (typeof STAFF_STATUSES)[number];

const WORDS: Record<StaffStatus, string> = {
  attended: 'marked as attended',
  no_show: 'marked as a no-show',
  committed: 'back to signed up',
};

const isStaffStatus = (value: unknown): value is StaffStatus =>
  typeof value === 'string' && (STAFF_STATUSES as readonly string[]).includes(value);

const volunteerAttendanceSet: AssistantActionHandler = (payload, nonprofitId) =>
  runTenantEdit(
    {
      table: 'volunteer_signups',
      idKey: 'signup_id',
      columns: { status: 'status' },
      noun: 'volunteer signup',
      patch: (p, live) => {
        if (!isStaffStatus(p.status)) return 'Did the volunteer attend, or not show up?';
        if (live.status === 'withdrawn')
          return 'This volunteer withdrew, so attendance stays as it is.';
        return { status: p.status, updated_at: new Date().toISOString() };
      },
      done: () =>
        `The volunteer is ${isStaffStatus(payload.status) ? WORDS[payload.status] : 'updated'}.`,
    },
    payload,
    nonprofitId,
  );

export const volunteerEditHandlers: Record<string, AssistantActionHandler> = {
  volunteer_attendance_set: volunteerAttendanceSet,
};
