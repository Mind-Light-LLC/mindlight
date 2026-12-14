/**
 * The Nonprofit Canonical Model (NCM) v1: assembly point and lookups.
 *
 * The spec's rationale, its type system, and the identity fields live in
 * `schema/types.ts`. The objects themselves live in `schema/fundraising.ts`
 * (what a development director owns) and `schema/delivery.ts` (what a program
 * director owns). Read `schema/types.ts` first; it is the document.
 *
 * This file stays the import everything else uses, so the split is invisible to
 * `intake.ts`, `profile.ts`, and the barrel.
 */

export {
  IDENTITY_FIELDS,
  type CanonicalField,
  type CanonicalObject,
  type CanonicalObjectName,
  type FieldTier,
  type FieldType,
} from './schema/types.ts';

import {
  IDENTITY_FIELDS,
  type CanonicalField,
  type CanonicalObject,
  type CanonicalObjectName,
} from './schema/types.ts';
import {
  campaign,
  gift,
  grant,
  organization,
  person,
  pledge,
  recurringGift,
} from './schema/fundraising.ts';
import { account, ledgerEntry } from './schema/finance.ts';
import {
  auctionLot,
  engagement,
  event,
  inventoryFlow,
  note,
  registration,
  serviceDelivery,
  volunteerShift,
} from './schema/delivery.ts';

export const CANONICAL_OBJECTS: readonly CanonicalObject[] = [
  person,
  organization,
  gift,
  pledge,
  recurringGift,
  campaign,
  grant,
  event,
  registration,
  auctionLot,
  volunteerShift,
  serviceDelivery,
  inventoryFlow,
  engagement,
  note,
  account,
  ledgerEntry,
];

/** Spec version. Adding an object or changing a field's tier bumps the minor. */
export const NCM_VERSION = '1.1.0';

export function canonicalObject(name: string): CanonicalObject | null {
  return CANONICAL_OBJECTS.find((o) => o.name === name) ?? null;
}

/** Every field on an object, identity fields included. */
export function fieldsOf(name: CanonicalObjectName): readonly CanonicalField[] {
  const object = canonicalObject(name);
  if (!object) return [];
  return [...IDENTITY_FIELDS, ...object.fields];
}

export function requiredFields(name: CanonicalObjectName): string[] {
  return fieldsOf(name)
    .filter((f) => f.tier === 'required')
    .map((f) => f.name);
}
