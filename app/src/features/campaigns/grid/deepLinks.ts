/**
 * Today's Campaigns tab ids, mapped to the card whose pop-up will hold that tab, so every
 * old link keeps working once the page is cards. The ids stay the link vocabulary
 * (`CAMPAIGN_TAB_GROUPS` in `CampaignsView.tsx`): Phil's navigation catalog and its Edge
 * mirror do not change. Pure.
 */
import { createTabToCardResolver } from '@lib/workspaceGrid';

/** This page's cards, stated here until `WORKSPACE_CARD_KEYS` in `@api` has a `campaigns` page. */
export const CAMPAIGNS_CARD_KEYS = [
  'raised',
  'gift-range',
  'case',
  'quiet-phase',
  'timeline',
] as const;
export type CampaignsCardKey = (typeof CAMPAIGNS_CARD_KEYS)[number];

/** Each of today's tab ids, and the card whose pop-up will hold its body. */
const TAB_CARDS: ReadonlyMap<string, CampaignsCardKey> = new Map<string, CampaignsCardKey>([
  // Overview lists the campaigns and their money, which is what Raised opens into.
  ['overview', 'raised'],
  ['case-builder', 'case'],
  ['quiet-phase', 'quiet-phase'],
  ['timeline', 'timeline'],
]);

/**
 * The card one of today's ids opens, bare (`timeline`) or as the dashboard writes it
 * (`campaigns:timeline`). Only the first segment after `campaigns:` names the tab, as the
 * sub-tab model reads it. Any other id returns null, which means the page itself.
 */
export const cardForTabId = createTabToCardResolver<CampaignsCardKey>({
  workspace: 'campaigns',
  tabs: TAB_CARDS,
});
