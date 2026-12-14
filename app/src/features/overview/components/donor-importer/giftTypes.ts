/**
 * Which rows of a gift export are not money the donor gave.
 *
 * Donor CRMs export more than received gifts in the same file. Little Green
 * Light's gift export mixes pledges with the installments paid against them,
 * soft credits with the gifts they credit, and in-kind gifts with cash
 * (`LGL_GIFTS` in supabase/functions/_shared/canonical/profiles/crm.ts carries
 * the vocabulary). Importing all of it as gifts counts a pledge's money twice,
 * credits one donor with another's gift, and records a donated item as cash.
 *
 * So these rows are not imported and are named in the review. An unrecognised
 * type imports as a gift, because refusing money that did arrive is worse.
 *
 * Pure.
 */

export type NotImportedGiftType = 'pledge' | 'soft_credit' | 'in_kind' | 'other_income';

const TYPES: Record<NotImportedGiftType, readonly string[]> = {
  // A pledge is a promise. The payments against it arrive as Installment or
  // "Pledge payment" rows, which are gifts and are imported.
  pledge: ['pledge', 'pledges', 'pledge commitment'],
  soft_credit: ['soft credit', 'soft credits', 'softcredit'],
  // In-kind gifts need a category and a valuation method before the database
  // will store them as non-cash (donations_noncash_requires_disclosure).
  in_kind: [
    'in kind',
    'inkind',
    'gift in kind',
    'in kind gift',
    'in kind donation',
    'non cash',
    'noncash',
  ],
  other_income: ['other income'],
};

function normalize(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ');
}

/** The reason a row is not a gift, or null when it is one. */
export function classifyGiftType(raw: string | null | undefined): NotImportedGiftType | null {
  const type = normalize(raw ?? '');
  if (!type) return null;
  for (const [kind, names] of Object.entries(TYPES) as [NotImportedGiftType, readonly string[]][]) {
    if (names.includes(type)) return kind;
  }
  return null;
}
