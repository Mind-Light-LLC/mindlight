/**
 * Plain wording for the Events and volunteers change cards (area cell
 * PHIL-EDIT-EVENTS-VOLUNTEERS). Each formatter turns one stored or proposed
 * value into the words the approver reads on a "from -> to" row.
 *
 * Pure. No `any`, no em dashes.
 */

import type { ChangeScalar } from '../../../world-model/registry/staleCheck.ts';

/** Event visibility: `nonprofit_events.is_public`. Null reads as the table default (public). */
export function eventVisibility(value: ChangeScalar): string {
  return value === false ? 'Private (only your team sees it)' : 'Public';
}

/** US dollars for auction values and bids. */
export function auctionDollars(value: ChangeScalar): string {
  const n = typeof value === 'number' ? value : Number(value);
  if (value === null || value === '' || !Number.isFinite(n)) return 'Not set';
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** Free text, with an empty value said in words. */
export function plainText(value: ChangeScalar): string {
  if (value === null) return 'Not set';
  const text = String(value).trim();
  return text.length > 0 ? text : 'Not set';
}

const AUCTION_STATUS_WORDS: Readonly<Record<string, string>> = {
  Draft: 'Draft (in the catalog)',
  Active: 'Listed on the bid sheet',
  Sold: 'Sold',
};

/** `event_auction_items.status`, exactly its CHECK vocabulary. */
export function auctionStatus(value: ChangeScalar): string {
  return typeof value === 'string' ? (AUCTION_STATUS_WORDS[value] ?? value) : 'Not set';
}

/**
 * Archive state. The stored value is `deleted_at` (null while the item is in
 * the catalog, a timestamp once archived); the proposed value is `true`.
 */
export function archiveState(value: ChangeScalar): string {
  return value === null || value === false || value === '' ? 'In the catalog' : 'Archived';
}

/**
 * Ticket check-in. The stored value is `event_tickets.check_in_status`; the
 * proposed value is the boolean `checked_in` arg.
 */
export function ticketCheckIn(value: ChangeScalar): string {
  if (value === true || value === 'checked_in') return 'Checked in';
  if (value === 'no_show') return 'Marked no-show';
  return 'Not checked in';
}

const SIGNUP_STATUS_WORDS: Readonly<Record<string, string>> = {
  committed: 'Signed up',
  attended: 'Attended',
  no_show: 'Did not show',
  withdrawn: 'Withdrew',
};

/** `volunteer_signups.status`, exactly its CHECK vocabulary. */
export function volunteerAttendance(value: ChangeScalar): string {
  return typeof value === 'string' ? (SIGNUP_STATUS_WORDS[value] ?? value) : 'Not set';
}
