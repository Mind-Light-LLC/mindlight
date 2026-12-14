/**
 * Home addresses on the card page (spec.md, "The page"). Home had no sub-tabs, so the only
 * new address is `home:<card>`, which opens that card's pop-up. `home` itself, and the
 * legacy ids the router still sends here (`overview`, `trail`, `about`, `impact`, bare or
 * with anything after a colon), open the page. Phil's navigation catalog does not change.
 * Pure.
 */
import { WORKSPACE_CARD_KEYS } from '@api';
import { parseColonTabId, type CardDeepLinkTarget } from '@lib/workspaceGrid';

/** A card Home can hold, its own or borrowed, from the closed catalog. */
export type HomeCardKey = (typeof WORKSPACE_CARD_KEYS)['home'][number];

/** The card a link opens. */
export type HomeCardLink = CardDeepLinkTarget<HomeCardKey>;

function isHomeCard(value: string): value is HomeCardKey {
  return (WORKSPACE_CARD_KEYS.home as readonly string[]).includes(value);
}

/**
 * The card a dashboard tab id opens on Home, or null for the page itself. Only
 * `home:<card>` with a card from Home's catalog opens one; an unknown card, a deeper
 * address and every other id read as the page.
 */
export function homeCardForTabId(tabId: string | null | undefined): HomeCardLink | null {
  const parsed = parseColonTabId(tabId, { workspace: 'home', allowBare: false, maxSegments: 2 });
  return parsed && isHomeCard(parsed.tab) ? { card: parsed.tab } : null;
}
