/**
 * What "record a gift by hand" sends to the finance pipeline, and the rules it
 * has to satisfy before it is allowed to leave the browser.
 *
 * Every constraint enforced here was read off the LIVE database on 2026-08-25,
 * not off a migration file:
 *
 *   donations_noncash_category_check          category must be one of eleven
 *   donations_noncash_requires_disclosure     non-cash needs category AND technique
 *   donations_monetization_policy_check       monetized | utilized
 *   donations.amount is numeric(10,2)         hard cap $99,999,999.99
 *
 * The amount cap is not defensive padding. `20260805170204` records that a food
 * bank's contributed-food line is a nine-figure row and that inserting one fails
 * with a bare "numeric field overflow", and that until the column is widened
 * "nothing in the product should imply otherwise". A form that accepts the
 * number and then fails at the database is exactly that implication, so the
 * refusal happens here, in words, with the reason.
 *
 * Pure. No network, no clock, no randomness: the caller supplies `externalId`
 * and `receivedDate`.
 */

export type RecordIncomeKind = 'daf' | 'securities' | 'in_kind' | 'mail';

/** The live CHECK list, minus `securities`, which is its own kind. */
export const IN_KIND_CATEGORIES = [
  { value: 'food', label: 'Food' },
  { value: 'pharmaceuticals', label: 'Pharmaceuticals' },
  { value: 'medical_supplies', label: 'Medical supplies' },
  { value: 'clothing', label: 'Clothing' },
  { value: 'vehicles', label: 'Vehicles' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'real_estate', label: 'Real estate' },
  { value: 'services', label: 'Professional services' },
  { value: 'use_of_facilities', label: 'Use of facilities' },
  { value: 'other', label: 'Something else' },
] as const;

/**
 * ASU 2020-07 requires the valuation technique and its inputs to be disclosed,
 * so these are offered as named methods rather than a free-text box: a reviewer
 * has to be able to check the sentence, and "estimated" is not a technique.
 */
export const VALUATION_TECHNIQUES: Record<RecordIncomeKind, string[]> = {
  securities: [
    'Average of the high and low quoted market price on the date of transfer',
    'Closing quoted market price on the date of transfer',
    'Broker confirmation of the proceeds received',
  ],
  in_kind: [
    'Published price for a like item in the principal market',
    'Wholesale or bulk price for like goods',
    'Standard billing rate for like services',
    'Donor-provided invoice or receipt',
    'Independent appraisal',
  ],
  daf: [],
  mail: [],
};

export const MONETIZATION_POLICIES = [
  { value: 'utilized', label: 'We used it in our programs' },
  { value: 'monetized', label: 'We sold it and used the proceeds' },
] as const;

/** donations.amount is numeric(10,2). Nine figures is the wall, not a guess. */
export const MAX_RECORDABLE_AMOUNT = 99_999_999.99;

export interface RecordIncomeInput {
  kind: RecordIncomeKind;
  amount: string | number;
  /** ISO yyyy-mm-dd, supplied by the caller so this stays clock-free. */
  receivedDate: string;
  donorName?: string;
  donorEmail?: string;
  /** True when the giver is an organization (a DAF sponsor, a company). */
  isOrganization?: boolean;
  noncashCategory?: string;
  valuationTechnique?: string;
  valuationBasis?: string;
  quantity?: string | number;
  unitOfMeasure?: string;
  monetizationPolicy?: string;
  checkNumber?: string;
  fund?: string;
  campaign?: string;
  note?: string;
  /** Idempotency key, minted once when the form opens. */
  externalId: string;
}

export interface RecordIncomePayload {
  donor: Record<string, unknown> | null;
  transaction: Record<string, unknown>;
}

export interface RecordIncomeRejected {
  ok: false;
  errors: Record<string, string>;
}

export interface RecordIncomeAccepted {
  ok: true;
  payload: RecordIncomePayload;
}

export type RecordIncomeValidation = RecordIncomeAccepted | RecordIncomeRejected;

/**
 * A written-out type guard rather than `if (!result.ok)`.
 *
 * This repo compiles with `strict: false`, and with `strictNullChecks` off
 * TypeScript will not narrow a discriminated union through a truthiness test on
 * a boolean-literal discriminant, so the plain form reports `errors` as missing
 * on the accepted arm. The guard narrows explicitly and keeps callers honest
 * about which arm they are in.
 */
export const isRecordIncomeRejected = (
  result: RecordIncomeValidation,
): result is RecordIncomeRejected => result.ok === false;

const isNonCash = (kind: RecordIncomeKind): boolean => kind === 'securities' || kind === 'in_kind';

const trimmed = (value: unknown): string => String(value ?? '').trim();

const numeric = (value: unknown): number | null => {
  const raw = trimmed(value).replace(/[$,]/g, '');
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
};

const splitName = (name: string): { first: string; last: string } => {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: name, last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
};

/** Written to `donations.source`, which is what the channel board reads back. */
const SOURCE_BY_KIND: Record<RecordIncomeKind, string> = {
  daf: 'daf',
  securities: 'manual_entry',
  in_kind: 'manual_entry',
  mail: 'mail',
};

export const validateRecordIncome = (input: RecordIncomeInput): RecordIncomeValidation => {
  const errors: Record<string, string> = {};
  const amount = numeric(input.amount);

  if (amount === null) {
    errors.amount = 'Enter what this gift is worth.';
  } else if (amount <= 0) {
    errors.amount = 'A recorded gift has to be more than zero.';
  } else if (amount > MAX_RECORDABLE_AMOUNT) {
    errors.amount =
      'A single record tops out at $99,999,999.99 today. Split this into more than one entry, or ask us to widen the column first.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed(input.receivedDate))) {
    errors.receivedDate = 'Pick the date you received it.';
  }

  if (isNonCash(input.kind)) {
    const category = input.kind === 'securities' ? 'securities' : trimmed(input.noncashCategory);
    if (!category) errors.noncashCategory = 'Say what kind of gift this was.';
    if (!trimmed(input.valuationTechnique)) {
      errors.valuationTechnique = 'A non-cash gift has to say how it was valued.';
    }
    const policy = trimmed(input.monetizationPolicy);
    if (policy && policy !== 'monetized' && policy !== 'utilized') {
      errors.monetizationPolicy = 'Choose whether you used it or sold it.';
    }
  }

  if (!trimmed(input.externalId)) {
    errors.externalId = 'This entry lost its key. Close the form and open it again.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const donorName = trimmed(input.donorName);
  const donorEmail = trimmed(input.donorEmail).toLowerCase();
  const asOrganization = Boolean(input.isOrganization);
  const split = asOrganization ? { first: '', last: '' } : splitName(donorName);

  // No name and no email means an anonymous gift, and inventing a contact for
  // one would put a row called "Unknown" in the donor workspace forever.
  const donor =
    donorName || donorEmail
      ? {
          first_name: split.first || null,
          last_name: split.last || null,
          org_name: asOrganization ? donorName : null,
          email: donorEmail || null,
          entity_type: asOrganization ? 'organization' : 'individual',
          identities: [
            {
              external_id: input.externalId,
              external_type: 'manual_entry',
              raw_data: { recorded_kind: input.kind },
            },
          ],
        }
      : null;

  const noncash = isNonCash(input.kind);
  const category = input.kind === 'securities' ? 'securities' : trimmed(input.noncashCategory);
  const quantity = numeric(input.quantity);
  const unitOfMeasure = trimmed(input.unitOfMeasure);

  return {
    ok: true,
    payload: {
      donor,
      transaction: {
        external_id: input.externalId,
        amount: amount as number,
        currency: 'usd',
        status: 'completed',
        source: SOURCE_BY_KIND[input.kind],
        donor_name: donorName || null,
        donor_email: donorEmail || null,
        received_date: trimmed(input.receivedDate),
        created_at: `${trimmed(input.receivedDate)}T12:00:00.000Z`,
        fund: trimmed(input.fund) || null,
        campaign: trimmed(input.campaign) || null,
        note: trimmed(input.note) || null,
        message: null,
        payment_method: input.kind === 'mail' ? 'check' : null,
        check_number: input.kind === 'mail' ? trimmed(input.checkNumber) || null : null,
        is_noncash: noncash,
        noncash_category: noncash ? category : null,
        valuation_technique: noncash ? trimmed(input.valuationTechnique) : null,
        valuation_basis: noncash ? trimmed(input.valuationBasis) || null : null,
        quantity: noncash && quantity !== null ? quantity : null,
        unit_of_measure: noncash && unitOfMeasure ? unitOfMeasure : null,
        // Reported per unit so the disclosure reconciles with the total, and
        // only when both halves of the fraction are actually known.
        unit_value:
          noncash && quantity !== null && quantity > 0 ? (amount as number) / quantity : null,
        monetization_policy: noncash ? trimmed(input.monetizationPolicy) || null : null,
        raw_data: { entered_by_hand: true, kind: input.kind },
      },
    },
  };
};
