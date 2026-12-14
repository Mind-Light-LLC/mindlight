/**
 * Shared pieces for the Donors area edit tools (PHIL-EDIT-DONORS).
 *
 * Every donor tool here is CLIENT-EXECUTED: Phil stages it on the Edge, the
 * person approves the card, and the write runs in the browser through the
 * `assistantActions` handler of the same name, under the person's own session
 * and RLS. The Edge capability handler therefore never writes: it refuses, so
 * nothing on the Edge can mutate a donor record even if something calls it.
 *
 * The value formatters turn a stored scalar into the words a change card shows.
 * A "from" that could not be read is never formatted here; the card prints its
 * own fixed sentence for that.
 *
 * Pure. No I/O, no `any`, no em dashes.
 */

import type {
  Capability,
  CapabilityHandler,
  CapabilityInputSchema,
  ParameterDef,
} from '../../../world-model/registry/types.ts';
import type { ChangeScalar } from '../../../world-model/registry/staleCheck.ts';

/** Fail-closed Edge handler: the write runs only on the client after approval. */
export const stagedForClientApproval: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This donor change is staged for the person to approve. It runs only after they ' +
      'approve it, in their own session; it is never executed from the Edge.',
  });

/** One donor write capability, workspace scoped, staged for client approval. */
export function donorWrite(
  name: string,
  description: string,
  properties: Record<string, ParameterDef>,
  required: string[],
  tags: string[],
): Capability {
  const input: CapabilityInputSchema = { type: 'object', properties, required };
  return {
    name,
    description,
    access: 'write',
    scope: 'workspace',
    domain: 'donors',
    input,
    output: {
      type: 'object',
      description: 'Confirmation that the donor change was staged for approval.',
      fields: { staged: { type: 'boolean' } },
    },
    preconditions: { requiresAuth: true },
    handler: stagedForClientApproval,
    tags: ['donors', 'client-bridge', ...tags],
  };
}

/** A required record id, with the read that supplies it. */
export function idParam(what: string, readHint: string): ParameterDef {
  return { type: 'string', description: `Id of the ${what}. ${readHint}` };
}

/** Plain text, or "Not set" for an empty value. */
export function textOrNotSet(value: ChangeScalar): string {
  if (value === null || value === '') return 'Not set';
  return String(value);
}

/** A dollar amount, or "Not set". */
export function money(value: ChangeScalar): string {
  if (value === null || value === '') return 'Not set';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return String(value);
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** A soft-delete column (`deleted_at`) or a requested `archived` flag. */
export function activeOrArchived(value: ChangeScalar): string {
  if (value === null || value === false) return 'Active';
  return 'Archived';
}

/** The gift's `thanked_at` column, or a requested `thanked` flag. */
export function thankedOrNot(value: ChangeScalar): string {
  if (value === null || value === false) return 'Not thanked yet';
  return 'Thanked';
}

/** A boolean on or off switch. */
export function onOrOff(value: ChangeScalar): string {
  return value === true ? 'On' : 'Off';
}

/** Household member roles, in the words the Households sheet uses. */
export function memberRole(value: ChangeScalar): string {
  if (value === 'primary') return 'Primary';
  if (value === 'spouse') return 'Spouse or partner';
  if (value === 'member') return 'Member';
  return textOrNotSet(value);
}

/** Soft credit reasons (the table's CHECK set), in plain words. */
export function creditReason(value: ChangeScalar): string {
  if (value === 'matching_gift') return 'Matching gift';
  if (value === 'solicited') return 'Solicited the gift';
  if (value === 'household') return 'Household member';
  if (value === 'other') return 'Other';
  return textOrNotSet(value);
}

/** Pledge status (the table's CHECK set), in plain words. */
export function pledgeStatus(value: ChangeScalar): string {
  if (value === 'active') return 'Active';
  if (value === 'fulfilled') return 'Fulfilled';
  if (value === 'written_off') return 'Written off';
  if (value === 'cancelled') return 'Cancelled';
  return textOrNotSet(value);
}

export const MEMBER_ROLES = ['primary', 'spouse', 'member'];
export const CREDIT_REASONS = ['matching_gift', 'solicited', 'household', 'other'];
export const INTERACTION_KINDS = ['note', 'call', 'meeting', 'email', 'letter', 'event'];
