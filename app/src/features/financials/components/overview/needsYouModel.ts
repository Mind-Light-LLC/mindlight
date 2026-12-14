import type { AttributionTxnLike } from '../../utils/operatingFinanceModel';
import {
  countUncodedExpenses,
  countUnthankedGifts,
  type GiftReadinessLike,
} from '../../utils/reportingReadinessModel';

/**
 * What needs a person, as doors beside the money flow.
 *
 * Every item is a fact the workspace already holds, counted by the same rules
 * Phil's `get_reporting_readiness` uses, so the card and Phil never disagree
 * about how much work is waiting. Nothing here is fetched: a second read to
 * decorate a side card is how the Overview got slow the first time.
 *
 * What is deliberately NOT here, and why:
 *
 *   Grants needing attention. The readiness model counts them, but the grant
 *   list is loaded by the finance view and not passed to this tab, and a
 *   second `listApplications` read for a chip is the wrong trade. Grants has
 *   its own workspace and its own doors.
 *
 *   Items blocking the 990. That count is the filing checklist's `review`
 *   rows, and the Overview does not hold the 990 inputs that feed it.
 *
 * `balancesKnown` false is an item rather than a warning: the headline card
 * is blank because of it, and the thing to do about it (enter balances in
 * Funds, or link a bank) is work with a door, not a caveat.
 */

export type NeedsYouDoor = 'inbox' | 'funds' | 'donors';

export interface NeedsYouItem {
  key: 'balances' | 'coding' | 'thanks';
  title: string;
  detail: string;
  /** How many things the item stands for. The card's count pill is their sum. */
  count: number;
  door: NeedsYouDoor;
}

export interface NeedsYouInput {
  transactions?: readonly AttributionTxnLike[] | null;
  gifts?: readonly GiftReadinessLike[] | null;
  /** False means nobody has recorded a cash balance, which is the empty state, not $0. */
  balancesKnown: boolean;
  /** Whether the host can open the Donors workspace. Without it the thank-you item has no door and is dropped. */
  canOpenDonors?: boolean;
  asOf?: Date;
}

export interface NeedsYouModel {
  items: NeedsYouItem[];
  openCount: number;
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export function buildNeedsYou(input: NeedsYouInput): NeedsYouModel {
  const items: NeedsYouItem[] = [];

  // First because the headline card is blank until it is done.
  if (!input.balancesKnown) {
    items.push({
      key: 'balances',
      title: 'Record your cash balances',
      detail: 'Enter them in Funds or link a bank. Runway fills in from there.',
      count: 1,
      door: 'funds',
    });
  }

  const uncoded = countUncodedExpenses(input.transactions ?? []);
  if (uncoded > 0) {
    items.push({
      key: 'coding',
      title: `Code ${uncoded} ${plural(uncoded, 'transaction', 'transactions')}`,
      detail: 'Waiting in the Spending inbox for a program or category',
      count: uncoded,
      door: 'inbox',
    });
  }

  const unthanked = countUnthankedGifts(input.gifts ?? [], input.asOf);
  if (unthanked > 0 && input.canOpenDonors !== false) {
    items.push({
      key: 'thanks',
      title: `Thank ${unthanked} recent ${plural(unthanked, 'gift', 'gifts')}`,
      detail: 'Completed in the last 30 days with no thank-you recorded',
      count: unthanked,
      door: 'donors',
    });
  }

  return { items, openCount: items.reduce((sum, item) => sum + item.count, 0) };
}
