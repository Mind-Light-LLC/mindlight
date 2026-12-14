/**
 * Case spine writes Phil stages and a person approves:
 *
 *   program_enroll_person    enroll one existing person in one program
 *   program_record_service   record one service delivered on one enrollment
 *
 * Both go through `programsApi` to the manage-programs door, which checks
 * workspace membership and runs the spine write on the CALLER'S session client,
 * so RLS and the confidentiality gate (`public.can_see_person`) stay the
 * authority. The door scopes every row to `nonprofit_id` and refuses an
 * enrollment it cannot see. Creates only, so there is no stale value to check.
 * No `any`, no em dashes.
 */

import { programsApi } from '../../../programs';
import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { APPROVAL_REQUIRED, errorText, fail, isApproved, text } from './shared';

/** Statuses a new enrollment may start in (the `program_enrollments` check set, minus exits). */
export const ENROLL_STATUSES = ['referred', 'waitlisted', 'active'] as const;

export const enrollPerson: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return fail(APPROVAL_REQUIRED);
  const personId = text(payload, 'person_id');
  const programId = text(payload, 'program_id');
  if (!personId) return fail('Who? A person id is required.');
  if (!programId) return fail('Which program? A program id is required.');
  const status = text(payload, 'status') || 'active';
  if (!(ENROLL_STATUSES as readonly string[]).includes(status)) {
    return fail(`A new enrollment starts as one of: ${ENROLL_STATUSES.join(', ')}.`);
  }

  const result = await programsApi.enrollPerson(nonprofitId, {
    personId,
    programId,
    status,
    stage: text(payload, 'stage') || null,
    notes: text(payload, 'notes') || null,
  });
  if (result.error) {
    const reason = errorText(result.error, 'the enrollment was refused');
    return fail(`Could not enroll this person: ${reason}. Nothing changed.`);
  }
  const data = (result.data ?? {}) as { enrollment?: unknown; alreadyEnrolled?: unknown };
  if (data.alreadyEnrolled === true) {
    return {
      success: true,
      data: data.enrollment ?? null,
      message: 'This person is already enrolled in that program. Nothing new was added.',
    };
  }
  return {
    success: true,
    data: data.enrollment ?? null,
    message: `Enrolled in the program as **${status}**.`,
  };
};

export const recordService: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return fail(APPROVAL_REQUIRED);
  const enrollmentId = text(payload, 'enrollment_id');
  const serviceId = text(payload, 'service_id');
  if (!enrollmentId) return fail('For whom? An enrollment id is required.');
  if (!serviceId) return fail('Which service? A service id is required.');

  let quantity = 1;
  if (payload.quantity !== undefined && payload.quantity !== null) {
    const n = typeof payload.quantity === 'string' ? Number(payload.quantity) : payload.quantity;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
      return fail('The quantity must be a number of zero or more.');
    }
    quantity = n;
  }
  const occurredAt = text(payload, 'occurred_at');
  if (occurredAt && Number.isNaN(new Date(occurredAt).getTime())) {
    return fail('The date of service could not be read. Use YYYY-MM-DD.');
  }

  const result = await programsApi.recordService(nonprofitId, {
    enrollmentId,
    serviceId,
    quantity,
    ...(occurredAt ? { occurredAt } : {}),
  });
  if (result.error) {
    const reason = errorText(result.error, 'the record was refused');
    return fail(`Could not record the service: ${reason}. Nothing changed.`);
  }
  const event = ((result.data ?? {}) as { event?: Record<string, unknown> }).event ?? null;
  const label = event && typeof event.service_label === 'string' ? event.service_label : 'Service';
  return { success: true, data: event, message: `**${label}** recorded (quantity ${quantity}).` };
};
