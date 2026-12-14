/**
 * The donor identity key, in one place, because there is no donors table.
 *
 * A donor in this workspace is an in-memory aggregate that
 * `src/features/donors/hooks/useDonorList.ts` builds by grouping `donations`:
 * normalized email first, and when a gift carries no email, the normalized
 * name. Anything persisted against a donor (an interaction, a follow-up) has to
 * carry that SAME key or it will attach to a person the next page load does not
 * recognise. This module is the single derivation both the write path
 * (`src/api/domains/donorActivity.ts` callers) and the read path (the timeline)
 * go through, so they cannot drift apart.
 *
 * Pure and React-free on purpose: it is unit-tested, and the API layer must be
 * able to call it without pulling a component tree in.
 */

/** Trimmed, lowercased email. Case and whitespace never split a person. */
export function normalizeDonorEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** Trimmed, lowercased display name, same normalization as the email. */
export function normalizeDonorName(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * The name the donor aggregate substitutes when a CRM contact has no name at
 * all. It is a placeholder shared by every nameless contact in the org, so it
 * can never be an identity: two different people would collide on it and end up
 * reading each other's notes.
 */
const PLACEHOLDER_NAME = 'unknown';

/**
 * The aggregate's own bucket for gifts carrying neither an email nor a name.
 * Like `PLACEHOLDER_NAME` it is shared by unrelated people, so it is refused as
 * an identity even though the aggregate uses it as a map key.
 */
const PLACEHOLDER_ID = 'anonymous';

/** The subset of the donor aggregate that identity is derived from. */
export interface DonorIdentityLike {
  /**
   * The aggregate's own map key (`DonorAggregate.id` in `useDonorList.ts`).
   * When present this IS the identity, and re-deriving it from the fields below
   * is not equivalent. See `donorKeyFor`.
   */
  id?: unknown;
  email?: unknown;
  name?: unknown;
  crmContactId?: unknown;
  orgName?: unknown;
}

/** The subset of a raw donation row that identity is derived from. */
export interface DonationIdentityLike {
  donor_email?: unknown;
  donor_name?: unknown;
}

/**
 * The persistence key for a donor aggregate.
 *
 * THE AGGREGATE'S `id` WINS, and re-deriving is only a fallback. This is not a
 * micro-optimization; the two answers genuinely differ, and the derived one is
 * wrong. `useDonorList` fixes a donor's map key from the DONATION rows
 * (`emailKey || name:<name>`) and then lets a matching CRM contact enrich the
 * record in place, including `if (!donor.email && realEmail) donor.email = ...`.
 * So a donor whose gifts carry no email but whose CRM contact has one ends up
 * holding an email that was never part of their identity. Deriving from the
 * fields then returns that email while every one of their donations still keys
 * to `name:<name>`, and the record's own gift stream filters itself down to
 * nothing. Notes written under the derived key would also move the day the CRM
 * link changed. Reading `id` cannot drift from the aggregate, because it IS the
 * aggregate's key.
 *
 * The fallback order matches the aggregate's for callers that legitimately hold
 * only an identity pair (the API layer, tests): email, then name, then (only
 * for a CRM contact with neither) the contact row id, which is stable and
 * unique where the placeholder name is not. Returns '' when the donor cannot be
 * identified at all; callers treat that as "not annotatable" rather than
 * inventing a bucket that would pool unrelated people together.
 */
export function donorKeyFor(donor: DonorIdentityLike | null | undefined): string {
  if (!donor) return '';
  const id = typeof donor.id === 'string' ? donor.id.trim() : '';
  if (id && id !== PLACEHOLDER_ID) return id;
  const email = normalizeDonorEmail(donor.email);
  if (email) return email;
  const name = normalizeDonorName(donor.name);
  if (name && name !== PLACEHOLDER_NAME) return `name:${name}`;
  const crmId = typeof donor.crmContactId === 'string' ? donor.crmContactId.trim() : '';
  if (crmId) return `crm:${crmId}`;
  return '';
}

/**
 * The same key derived from a raw donation row, so a gift and a note about the
 * same person land on one timeline. A donation carries no CRM id in practice,
 * so there is no third fallback here.
 */
export function donorKeyForDonation(row: DonationIdentityLike | null | undefined): string {
  if (!row) return '';
  const email = normalizeDonorEmail(row.donor_email);
  if (email) return email;
  const name = normalizeDonorName(row.donor_name);
  if (name && name !== PLACEHOLDER_NAME) return `name:${name}`;
  return '';
}

/**
 * The donor's display name for a row that has to be readable away from the
 * donor record (the Today follow-up strip). Falls back to the organization name,
 * then to the email, and finally says "Anonymous" rather than rendering blank.
 */
export function donorLabelFor(donor: DonorIdentityLike | null | undefined): string {
  if (!donor) return 'Anonymous';
  const name = typeof donor.name === 'string' ? donor.name.trim() : '';
  if (name && name.toLowerCase() !== PLACEHOLDER_NAME) return name;
  const org = typeof donor.orgName === 'string' ? donor.orgName.trim() : '';
  if (org) return org;
  const email = typeof donor.email === 'string' ? donor.email.trim() : '';
  if (email) return email;
  return 'Anonymous';
}
