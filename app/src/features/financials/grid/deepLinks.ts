/**
 * Old Finance links open cards. Today's tab and Spending pill ids stay the link
 * vocabulary (spec.md, "The page"), so Phil's navigation catalog and its Edge mirror
 * do not change: the card page opens the matching card's pop-up instead of a tab.
 */
import { normalizeSpendingPill, parseFinancialsRoute } from '@lib/financialsNavigate';
import { createTabToCardResolver } from '@lib/workspaceGrid';

/** The card each tab id opens. `overview`, `goals` and every id not here open the page. */
const CARD_FOR_TAB: ReadonlyMap<string, string> = new Map([
  ['income', 'income'],
  ['receipts', 'income'],
  ['mappings', 'income'],
  ['payouts', 'payouts'],
  ['funds', 'funds'],
  ['spending', 'spending'],
  ['tax', 'tax'],
  ['reports', 'board-packet'],
  ['statements', 'statements'],
  ['reconcile', 'books-cpa'],
  ['close', 'books-cpa'],
  ['books', 'books-cpa'],
  ['receivables', 'pledges'],
]);

/** Inside Spending, the pill picks the card. Legacy pill ids normalize first. */
const CARD_FOR_SPENDING_PILL: ReadonlyMap<string, string> = new Map([
  ['inbox', 'spending'],
  ['vendors', 'bills'],
  ['overhead', 'payroll'],
  ['requests', 'requests'],
  ['recurring', 'recurring-expenses'],
  ['bases', 'allocation-bases'],
]);

const resolveTabCard = createTabToCardResolver<string>({
  caseInsensitive: true,
  tabs: CARD_FOR_TAB,
});

/**
 * The card a tab id opens, with the Spending pill when the tab is `spending`.
 * Null means the page itself.
 */
export function financeCardForTab(
  tab: string | null | undefined,
  spendingPill?: string | null,
): string | null {
  const card = resolveTabCard(tab);
  if (card === 'spending' && spendingPill) {
    const cleanPill = spendingPill.trim().toLowerCase();
    return (
      CARD_FOR_SPENDING_PILL.get(cleanPill) ??
      CARD_FOR_SPENDING_PILL.get(normalizeSpendingPill(cleanPill)) ??
      null
    );
  }
  return card;
}

/** The card a dashboard deep link such as `financials:spending:vendors` opens, or null for the page. */
export function financeCardForRoute(routeTabId: string | null | undefined): string | null {
  const route = parseFinancialsRoute(routeTabId);
  if (route.tab === 'spending' && routeTabId) {
    const trimmed = routeTabId.trim().toLowerCase();
    const rest = trimmed.startsWith('financials:') ? trimmed.slice('financials:'.length) : trimmed;
    const parts = rest.split(':').filter(Boolean);
    if (parts[0] === 'spending' && parts[1]) {
      return financeCardForTab('spending', parts[1]);
    }
  }
  return financeCardForTab(route.tab, route.spendingPill);
}
