/**
 * Who is on Today's "Say thank you" list, decided in one place. The Today view
 * (`AttentionView`) and the card page's people fold (`grid/data/DonorCardData`) both
 * read it, so the `today` card's "To thank" count is the length of the list its
 * pop-up shows.
 *
 * The rule (questions.md, Donors question 5): a recent giver stays on the list until
 * every one of their gifts is thanked in Mind Light. A gift is thanked only when its
 * row carries `thanked_at`, which is set after an approved thank-you email sends
 * (`StewardshipSendAction`); this page has no way to mark a gift thanked by hand. A
 * giver with no gift left to thank is off the list, even when every gift on record is
 * thanked: the list never falls back to every recent giver.
 */

/** The two fields of a gift row the rule reads. */
interface GiftRow {
  id?: unknown;
  thanked_at?: unknown;
}

/** The ids of gift rows not yet thanked in Mind Light. A row with no id cannot be matched. */
function unthankedGiftIds(donations: readonly unknown[]): Set<string> {
  const ids = new Set<string>();
  for (const row of donations) {
    const gift = row as GiftRow | null | undefined;
    if (gift?.id != null && !gift.thanked_at) ids.add(String(gift.id));
  }
  return ids;
}

/**
 * Today's "Say thank you" list: of the recent givers handed in (`computeAttention`'s
 * `thankYous`), those with at least one gift not yet thanked in Mind Light, in order.
 */
export function openThankYous<T extends { donationIds?: unknown[] }>(
  givers: readonly T[],
  donations: readonly unknown[],
): T[] {
  const unthanked = unthankedGiftIds(donations);
  return givers.filter((giver) => {
    const ids = Array.isArray(giver.donationIds) ? giver.donationIds : [];
    return ids.some((id) => unthanked.has(String(id)));
  });
}
