/**
 * The words that go next to a household number.
 *
 * Kept pure and tested because this is where the honesty contract is actually
 * kept: the rule is not "do not double count", it is "say what the number is".
 * A household total that silently omitted soft credits, or silently included
 * them, would be wrong in the same way either direction. Every caption below
 * names which of the two it is showing.
 */

import { attributedTotal, type HouseholdRollup } from './householdModel';

export function money(n: number): string {
  return `$${Math.round(n || 0).toLocaleString()}`;
}

/**
 * The amount slot on a directory row, or null when there is no amount to show.
 *
 * WHY NULL RATHER THAN $0. A donor aggregate's `totalGiven` is 0 in two very
 * different situations: the org recorded gifts totalling nothing, and the org
 * recorded no gifts at all. The second is the common one here. 4,214 of prod's
 * crm_contacts rows carry `total_given`, and ZERO of them are populated, so
 * every contact who exists only in the CRM arrives with `totalGiven` 0 and
 * `giftCount` 0. Printing "$0" for those renders a fabricated figure derived
 * from a column that is NULL on every row, which is exactly what the honesty
 * contract forbids. `giftCount` is the discriminator: no gifts means no number.
 */
export function recordedAmount(totalGiven: number, giftCount: number): string | null {
  return giftCount > 0 ? money(totalGiven) : null;
}

export function shortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * The single muted context line under a household name. Members, gifts, and the
 * latest gift date, plus the words "recorded gifts" whenever soft credits exist
 * for this household, so the amount beside it is never ambiguous.
 */
export function householdSummaryLine(h: HouseholdRollup): string {
  const parts = [plural(h.memberCount, 'person', 'people')];
  if (h.recordedGiftCount > 0) {
    parts.push(plural(h.recordedGiftCount, 'recorded gift', 'recorded gifts'));
  } else {
    parts.push('no recorded gifts');
  }
  const last = shortDate(h.lastGiftAt);
  if (last) parts.push(`last gift ${last}`);
  if (h.softCreditCount > 0) parts.push('soft credits tracked separately');
  return parts.join(' · ');
}

/** What the big number on a household row IS. Always rendered with the number. */
export function householdTotalLabel(h: HouseholdRollup): string {
  return h.softCreditCount > 0 ? 'Recorded gifts only' : 'Recorded gifts';
}

/**
 * The explanation shown inside an expanded household. Returns an empty array
 * when there is nothing to explain, so the surface stays quiet by default.
 */
export function householdCreditNotes(h: HouseholdRollup): string[] {
  const notes: string[] = [];
  if (h.softCreditCount === 0) return notes;

  if (h.softCreditedTotal > 0) {
    notes.push(
      `${money(h.softCreditedTotal)} is soft credited to this household from gifts recorded to someone else. ` +
        'That is attribution, not income: it is not part of the total above and it changes no financial report. ' +
        `Recorded plus attributed would be ${money(attributedTotal(h))}.`,
    );
  }
  if (h.alreadyCountedCreditCount > 0) {
    notes.push(
      `${plural(h.alreadyCountedCreditCount, 'soft credit adds', 'soft credits add')} nothing here, because this household already records that gift. Each gift is counted once.`,
    );
  }
  if (h.unknownAmountCreditCount > 0) {
    notes.push(
      `${plural(h.unknownAmountCreditCount, 'soft credit', 'soft credits')} could not be valued because the gift is not in the loaded set, so no amount is shown for ${h.unknownAmountCreditCount === 1 ? 'it' : 'them'}.`,
    );
  }
  return notes;
}

/** The muted line under a member name inside an expanded household. */
export function memberSummaryLine(
  donor: {
    totalGiven: number;
    giftCount: number;
    lastGift: string | null;
  } | null,
): string {
  if (!donor || donor.giftCount === 0) return 'No recorded gifts';
  const parts = [`${money(donor.totalGiven)} lifetime`, plural(donor.giftCount, 'gift', 'gifts')];
  const last = shortDate(donor.lastGift);
  if (last) parts.push(`last ${last}`);
  return parts.join(' · ');
}

/** One soft-credit row, described in full so nothing about it is implied. */
export function softCreditLine(
  credit: {
    amount: number | null;
    credit_reason: string;
  },
  giftAmount: number | null,
): string {
  const REASONS: Record<string, string> = {
    matching_gift: 'Matching gift',
    solicited: 'Solicited the gift',
    household: 'Household member',
    other: 'Other',
  };
  const reason = REASONS[credit.credit_reason] ?? credit.credit_reason;
  if (credit.amount != null) return `${money(credit.amount)} credited · ${reason}`;
  if (giftAmount != null) return `Whole gift credited (${money(giftAmount)}) · ${reason}`;
  return `Whole gift credited · ${reason}`;
}
