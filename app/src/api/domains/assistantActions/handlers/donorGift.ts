/**
 * The gift a `donor-add` card records. One parser, run twice: by
 * `validateAssistantActionInput` before a card is drafted, and by the `donor-add`
 * handler after a named person approves it, so an approval can never write what
 * staging would have refused.
 *
 * A donor arrives with the gift that made them one, and `donor-add` writes a
 * `donations` row, so the amount is required: an unknown amount is refused, never
 * saved as 0. Phil stages `amount_cents` (integer cents, like every newer money tool);
 * `donations.amount` is a dollar column (numeric(10,2)), so the conversion happens
 * once, here, on exact cents.
 *
 * WRITE PATH. The browser cannot insert a donation: introspected live 2026-11-30,
 * `donations` grants no INSERT to `authenticated` and has no INSERT policy. So the gift
 * goes through `financialsApi.recordIncome` (`finance-orchestrator`, provider
 * `manual-entry`), the same door the hand-entry form uses, in the same payload shape
 * (`recordIncomePayload.ts` in Financials).
 *
 * The Edge capability (`_shared/world-model/registry/sharedContractCapabilities.ts`)
 * declares the same fields and methods; the two runtimes cannot import each other, so
 * the small contract is repeated on purpose.
 *
 * No `any`. No em dashes.
 */

import type { AssistantActionPayload } from '../../assistantActionsTypes';

export const DONOR_GIFT_METHODS = [
  'check',
  'cash',
  'card',
  'ach',
  'wire',
  'online',
  'other',
] as const;
export type DonorGiftMethod = (typeof DONOR_GIFT_METHODS)[number];

export interface DonorGift {
  donorName: string;
  donorEmail: string | null;
  amountCents: number;
  /** `amountCents` in the dollar unit `donations.amount` stores. */
  amountDollars: number;
  giftDate: string | null;
  method: DonorGiftMethod | null;
  note: string | null;
}

export interface DonorGiftAccepted {
  ok: true;
  gift: DonorGift;
}
export interface DonorGiftRejected {
  ok: false;
  reasonCode: string;
  message: string;
}
export type DonorGiftParse = DonorGiftAccepted | DonorGiftRejected;

/**
 * A written-out guard rather than `if (!parsed.ok)`: this repo compiles with
 * `strict: false`, where a boolean-literal discriminant does not narrow.
 */
export const isDonorGiftRejected = (parsed: DonorGiftParse): parsed is DonorGiftRejected =>
  parsed.ok === false;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(payload: AssistantActionPayload, key: string): string {
  const value = payload[key];
  return typeof value === 'string' ? value.trim() : '';
}

function fail(reasonCode: string, message: string): DonorGiftParse {
  return { ok: false, reasonCode, message };
}

function isMethod(value: string): value is DonorGiftMethod {
  return (DONOR_GIFT_METHODS as readonly string[]).includes(value);
}

/** Parse and check a staged gift. Never fills a missing amount, date or method in. */
export function parseDonorGift(payload: AssistantActionPayload): DonorGiftParse {
  const name = text(payload, 'name');
  const email = text(payload, 'email');
  if (!email && name.length < 2) {
    return fail(
      'missing_donor_identity',
      'Add at least a donor name (two or more characters) or a valid email so we can record them.',
    );
  }
  if (email && !EMAIL_RE.test(email)) {
    return fail(
      'invalid_email',
      "That donor email doesn't look valid. Check the address and try again.",
    );
  }
  const cents = payload.amount_cents;
  if (cents === undefined || cents === null || cents === '') {
    return fail(
      'missing_gift_amount',
      'How much was the gift? A donor is recorded with their gift, so the amount is needed. Nothing was saved.',
    );
  }
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents) || cents <= 0) {
    return fail(
      'invalid_gift_amount',
      'The gift amount must be a positive whole number of cents. Nothing was saved.',
    );
  }
  const giftDate = text(payload, 'gift_date');
  if (giftDate && (!DATE_RE.test(giftDate) || Number.isNaN(Date.parse(giftDate)))) {
    return fail('invalid_gift_date', 'The gift date must be YYYY-MM-DD. Nothing was saved.');
  }
  const method = text(payload, 'method').toLowerCase();
  if (method && !isMethod(method)) {
    return fail(
      'invalid_gift_method',
      `The gift method must be one of ${DONOR_GIFT_METHODS.join(', ')}. Nothing was saved.`,
    );
  }
  return {
    ok: true,
    gift: {
      donorName: name || email,
      donorEmail: email || null,
      amountCents: cents,
      amountDollars: cents / 100,
      giftDate: giftDate || null,
      method: method && isMethod(method) ? method : null,
      note: text(payload, 'notes') || null,
    },
  };
}

export interface GiftIncomePayload {
  donor: Record<string, unknown> | null;
  transaction: Record<string, unknown>;
}

function splitName(name: string): { first: string; last: string } {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: name, last: '' };
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1] };
}

/**
 * The `finance-orchestrator` manual-entry payload for one approved gift.
 * `externalId` is the idempotency key: a repeated submit updates one row.
 */
export function giftIncomePayload(gift: DonorGift, externalId: string): GiftIncomePayload {
  const named = gift.donorName && gift.donorName !== gift.donorEmail ? gift.donorName : '';
  const split = splitName(named);
  return {
    donor: {
      first_name: split.first || null,
      last_name: split.last || null,
      org_name: null,
      email: gift.donorEmail?.toLowerCase() ?? null,
      entity_type: 'individual',
      identities: [
        {
          external_id: externalId,
          external_type: 'manual_entry',
          raw_data: { recorded_kind: 'phil_donor_add' },
        },
      ],
    },
    transaction: {
      external_id: externalId,
      amount: gift.amountDollars,
      currency: 'usd',
      status: 'completed',
      source: 'assistant-intake',
      donor_name: gift.donorName,
      donor_email: gift.donorEmail,
      received_date: gift.giftDate,
      ...(gift.giftDate ? { created_at: `${gift.giftDate}T12:00:00.000Z` } : {}),
      note: gift.note,
      message: null,
      payment_method: gift.method,
      is_noncash: false,
      raw_data: { entered_by: 'phil_donor_add', amount_cents: gift.amountCents },
    },
  };
}
