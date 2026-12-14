/**
 * One Kindful page to the exact rows the import writes. Pure.
 *
 * Reuses the shipped mappers (`mapKindfulContact`, `mapKindfulTransaction`) and
 * projections (`constituentRow`, `giftRow`) so a paged import writes the same
 * columns as `KindfulAdapter.fullSync`. Two deliberate differences, both because
 * a page sees only part of the file:
 *
 * - Contact rows drop the four lifetime rollup columns. A page of contacts has
 *   not seen their gifts, so `constituentRow` would write zeros over whatever is
 *   there. Giving totals are derived from `donations` by the
 *   `donor_giving_rollup` view (20260823070608), not read off these columns.
 * - A gift finds its donor through contacts already written (earlier pages and
 *   earlier imports), passed in as `KnownContact`, and carries the contact's id
 *   in `crm_contact_id`, which the full sync never set.
 *
 * A record with no provider id is skipped and not counted: with no id it cannot
 * be written idempotently, so a retried page would duplicate it. No `any`.
 */

import { mapKindfulContact, mapKindfulTransaction } from '../adapters/mappers/crmMappers.ts';
import { constituentRow, giftRow, type RowContext } from '../adapters/mappers/rows.ts';
import type { KnownContact } from './types.ts';

const ROLLUP_COLUMNS = ['total_given', 'gift_count', 'first_gift_date', 'last_gift_date'];

export interface ContactPageRows {
  rows: Record<string, unknown>[];
  externalIds: string[];
}

export function contactRowsForPage(records: unknown[], ctx: RowContext): ContactPageRows {
  const rows: Record<string, unknown>[] = [];
  const externalIds: string[] = [];
  for (const raw of records) {
    const contact = mapKindfulContact(raw);
    if (!contact.external_id) continue;
    const row = constituentRow(contact, ctx, 'kindful');
    for (const column of ROLLUP_COLUMNS) delete row[column];
    rows.push(row);
    externalIds.push(contact.external_id);
  }
  return { rows, externalIds };
}

/** The donor ids a page of transactions names, for one bounded lookup. */
export function donorIdsForPage(records: unknown[]): string[] {
  const ids = new Set<string>();
  for (const raw of records) {
    const donor = mapKindfulTransaction(raw).constituent_external_id;
    if (donor) ids.add(donor);
  }
  return [...ids];
}

export function giftRowsForPage(
  records: unknown[],
  ctx: RowContext,
  known: KnownContact[],
): Record<string, unknown>[] {
  const byExternalId = new Map(known.map((c) => [c.externalId, c]));
  const rows: Record<string, unknown>[] = [];
  for (const raw of records) {
    const gift = mapKindfulTransaction(raw);
    if (!gift.external_id) continue;
    const donor = gift.constituent_external_id
      ? byExternalId.get(gift.constituent_external_id)
      : undefined;
    rows.push(
      giftRow(
        gift,
        ctx,
        'kindful',
        // Kindful transactions are money already received (see KindfulAdapter).
        'completed',
        donor ? { name: donor.name, email: donor.email } : undefined,
        donor?.id ?? null,
      ),
    );
  }
  return rows;
}
