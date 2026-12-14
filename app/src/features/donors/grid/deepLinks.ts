/**
 * Old Donors addresses on the card page (spec.md, "The page"): each sub-tab id,
 * live or retired, names the card whose pop-up it opens. The tab ids stay the link
 * vocabulary, so Phil's navigation catalog and its Edge mirror do not change.
 */
import { createTabToCardResolver, type CardDeepLinkTarget } from '@lib/workspaceGrid';
import type { OutreachState } from '../donor-outreach-log/outreachModel';
import { DONORS_RETIRED_TAB_HOMES } from '../donorsTabGroups';

/** Every Donors card key in pages.md: the default page first, then the gallery. */
export const DONORS_CARD_KEYS = [
  'today',
  'giving',
  'retention',
  'lapsed',
  'outreach',
  'gift-sizes',
  'thanks',
  'commitments',
  'directory',
  'segments',
  'new-donors',
  'statements',
  'automations',
  'reports',
] as const;

export type DonorsCardKey = (typeof DONORS_CARD_KEYS)[number];

export interface DonorsDeepLink extends CardDeepLinkTarget<DonorsCardKey> {
  /** The state the Outreach pop-up opens on, as the tab did: `activity` on Waiting. */
  outreachState?: OutreachState;
}

/**
 * `today` is the page itself: the page is Today's home and the tab every visit
 * defaults to, so it never opens a pop-up over the page. Retired ids not listed
 * here follow `DONORS_RETIRED_TAB_HOMES` to their live tab.
 */
const LINKS = new Map<string, DonorsDeepLink | null>([
  ['today', null],
  ['directory', { card: 'directory' }],
  ['segments', { card: 'segments' }],
  ['commitments', { card: 'commitments' }],
  ['outreach', { card: 'outreach', outreachState: 'drafts' }],
  ['automations', { card: 'automations' }],
  ['reports', { card: 'giving' }],
  ['activity', { card: 'outreach', outreachState: 'waiting' }],
]);

const resolveDonorsSubTab = createTabToCardResolver<DonorsDeepLink>({
  tabs: LINKS,
  aliases: DONORS_RETIRED_TAB_HOMES,
});

/** The card a Donors sub-tab id opens, or null for the page itself and unknown ids. */
export function donorsDeepLink(subTab: string): DonorsDeepLink | null {
  return resolveDonorsSubTab(subTab);
}
