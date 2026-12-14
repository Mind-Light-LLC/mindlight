/**
 * Today's Compliance tab ids, mapped to the card whose pop-up will hold them, so every old
 * link keeps working once the page is a grid of cards. The ids stay the link vocabulary
 * (`verification:<id>`): Phil's navigation catalog and its Edge mirror do not change. Pure.
 */
import { createTabToCardResolver, type CardDeepLinkTarget } from '@lib/workspaceGrid';

/** A card the Compliance page can hold. Local until the shared catalog registers the page. */
export type ComplianceCardKey =
  | 'obligations'
  | 'organization'
  | 'verification'
  | 'where-you-operate'
  | 'go-live'
  | 'annual-figures';

/** Each of today's tab ids, and the card whose pop-up will hold its body. */
const TAB_CARDS: ReadonlyMap<string, ComplianceCardKey> = new Map<string, ComplianceCardKey>([
  ['filing', 'obligations'],
  ['restricted-funds', 'obligations'],
  ['governance', 'obligations'],
  ['reports', 'obligations'],
  ['identity', 'verification'],
  // The 501(c)(3) check is a verification step. The `organization` card is the record's facts.
  ['organization', 'verification'],
  ['go-live', 'go-live'],
  ['jurisdiction', 'where-you-operate'],
]);

export interface ComplianceDeepLink extends CardDeepLinkTarget<ComplianceCardKey> {
  /** Today's tab id, which the pop-up opens on: one card holds several tabs. */
  tab: string;
}

/**
 * Where one of today's ids lands, bare (`filing`) or as the dashboard writes it
 * (`verification:filing`). Only the first segment after `verification:` names the tab, as
 * the sub-tab model reads it. Any other id returns null, which means the page itself.
 */
export const complianceDeepLink = createTabToCardResolver<ComplianceCardKey, ComplianceDeepLink>({
  workspace: 'verification',
  tabs: TAB_CARDS,
  mapMatch: (card, parsed) => ({ card, tab: parsed.tab }),
});

/** The card one of today's ids opens, or null for the page itself. */
export function cardForTabId(tabId: string | null | undefined): ComplianceCardKey | null {
  return complianceDeepLink(tabId)?.card ?? null;
}
