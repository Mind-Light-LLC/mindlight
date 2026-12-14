import type { Archetype, Confidentiality } from './types.ts';

/**
 * Family policy: the small set of judgements derivation is allowed to make
 * without evidence from the organisation itself.
 *
 * Everything here is a DEFAULT, carried into a draft with provenance
 * `archetype` so a reviewer can see that nobody confirmed it. The values are
 * deliberately few. Each one is a claim about a whole family of tools, and a
 * wrong default that looks authored is worse than an empty field.
 */

/** The connector families, matching the files under `profiles/`. */
export type Family =
  | 'auction'
  | 'books'
  | 'casework'
  | 'crm'
  | 'food'
  | 'funding'
  | 'gatherings'
  | 'giving'
  | 'services';

/** Families whose exports describe program delivery rather than fundraising. */
export const DELIVERY_FAMILIES: readonly Family[] = ['casework', 'food', 'services'];

/**
 * How a family's work is shaped over time.
 *
 *   direct_service  many short contacts, no cohort, open-ended. Pantry, shelter.
 *   cohort          people move through a defined span together. Workforce.
 *   episodic        a case opens, accrues contacts, and closes. Legal, clinical.
 *
 * Only `direct_service` and `episodic` are derivable. Nothing in a column
 * layout distinguishes a cohort program from an open-ended one: the difference
 * is whether intake is batched, and no export says so. `cohort` therefore
 * exists in the type and is never returned here, which is why the map below is
 * partial rather than exhaustive over `Archetype`.
 */
export const FAMILY_ARCHETYPE: Readonly<Record<Family, Archetype>> = {
  casework: 'episodic',
  services: 'direct_service',
  food: 'direct_service',
  // Fundraising families still resolve, because an organisation whose only
  // export is a CRM still runs programs; we simply have no evidence of shape.
  auction: 'direct_service',
  books: 'direct_service',
  crm: 'direct_service',
  funding: 'direct_service',
  gatherings: 'direct_service',
  giving: 'direct_service',
};

/**
 * Why `sealed` is never derived, and must never become derivable.
 *
 * A program is sealed because a person decided that exposing its records could
 * get somebody hurt. That is a judgement about the people served, not about the
 * software they were recorded in. Two organisations can run the identical
 * Apricot export where one is a food referral desk and the other is a shelter
 * for people fleeing violence, and nothing in the columns tells them apart.
 *
 * Deriving `sealed` would also fail in the more dangerous direction: an
 * organisation shown a pre-ticked "sealed" box learns to accept the default
 * rather than to make the decision, and the one case where the default is wrong
 * is the case that matters. `restricted` is the strongest class derivation may
 * propose, and the review screen asks the sealing question in words.
 */
export const SEALED_IS_NEVER_DERIVED = true as const;

/**
 * Confidentiality is decided by what an export CONTAINS, not by which family
 * file its profile was authored in.
 *
 * This started as a family map and was wrong on its second test. `services.ts`
 * holds Clarity HMIS next to Link2Feed because both are service exports, so a
 * family key gave a pantry the same default as a homelessness system while
 * `food.ts` gave the neighbouring pantry tool the opposite one. The family
 * grouping is an authoring convenience; it carries no claim about privacy.
 *
 * The property that actually matters is whether the export records what an
 * identified person received. Anything emitting `service_delivery` does, so it
 * defaults to `restricted` and an organisation can relax it deliberately.
 * Inventory, ledgers, gifts and event registrations do not, so they stay `open`.
 * Defaulting the other way and hoping somebody tightens it is the failure this
 * whole model exists to prevent.
 */
export const DELIVERY_DEFAULT: Confidentiality = 'restricted';
export const NON_DELIVERY_DEFAULT: Confidentiality = 'open';

export function confidentialityFor(describesDelivery: boolean): Confidentiality {
  return describesDelivery ? DELIVERY_DEFAULT : NON_DELIVERY_DEFAULT;
}

/**
 * The word an organisation uses for a person they serve, keyed by the noun its
 * own export already uses. Derivation prefers whichever of these appears in
 * THEIR headers over any default, because the point of a descriptor is that the
 * product speaks their language back to them.
 *
 * Keys are normalized header fragments; the matcher does a substring test, so
 * "Participant ID" and "Participant Name" both resolve to participant.
 */
export const PERSON_LABEL_LEXICON: readonly (readonly [string, string])[] = [
  ['survivor', 'survivor'],
  ['participant', 'participant'],
  ['neighbor', 'neighbor'],
  ['guest', 'guest'],
  ['seeker', 'seeker'],
  ['scholar', 'scholar'],
  ['student', 'student'],
  ['patient', 'patient'],
  ['resident', 'resident'],
  ['household', 'household'],
  ['consumer', 'consumer'],
  ['member', 'member'],
  ['clientid', 'client'],
  ['clientname', 'client'],
  ['client', 'client'],
];

/** Fallback person label per archetype, when no header noun gives a better one. */
export const ARCHETYPE_PERSON_LABEL: Readonly<Record<Archetype, string>> = {
  direct_service: 'participant',
  cohort: 'participant',
  episodic: 'client',
};

/**
 * Canonical fields the SPINE holds as real typed columns. They are excluded
 * from the derived descriptor field list: a descriptor exists to declare the
 * fields a table does NOT have, and repeating `occurred_at` in it would invite
 * two places to disagree about the same value.
 */
export const SPINE_COLUMN_FIELDS: readonly string[] = [
  'external_id',
  'source',
  'person_id',
  'enrollment_id',
  'program_name',
  'occurred_at',
  'service_type',
  'created_at',
  'updated_at',
];

/**
 * Fields that describe ONE contact rather than the case around it. They belong
 * on an encounter row and would be meaningless on an enrollment, which spans
 * many contacts: a case does not have "a quantity", each visit does.
 */
export const ENCOUNTER_ONLY_FIELDS: readonly string[] = ['quantity', 'unit'];

/**
 * Canonical `roles` values that name somebody an organisation SERVES. A profile
 * asserting any other role (donor, volunteer) says nothing about what to call a
 * program participant, so those are ignored when picking a person label.
 */
export const SERVED_ROLE_VALUES: readonly string[] = ['client', 'participant', 'member'];

export function familyArchetype(family: Family): Archetype {
  return FAMILY_ARCHETYPE[family];
}
