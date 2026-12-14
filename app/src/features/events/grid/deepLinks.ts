/**
 * Today's Events tab ids, mapped to the card whose pop-up opens them, so every old link
 * keeps working (workspace-card-grid/spec.md, "The page"). The ids stay the link vocabulary:
 * Phil's navigation catalog and its Edge mirror do not change. Pure.
 */
import { createTabToCardResolver } from '@lib/workspaceGrid';

/**
 * The cards the Events page holds. The shared catalog (`WORKSPACE_CARD_KEYS` in `@api`) does
 * not list an `events` page yet; the cell that registers it takes these keys from here.
 */
export const EVENTS_CARD_KEYS = [
  'next',
  'calendar',
  'ticketing',
  'auction',
  'attendance',
  'collateral',
] as const;

export type EventsCardKey = (typeof EVENTS_CARD_KEYS)[number];

/** Each of today's tab ids (`eventsTabGroups.ts`), and the card whose pop-up holds its body. */
const TAB_CARDS: ReadonlyMap<string, EventsCardKey> = new Map<string, EventsCardKey>([
  // The Overview tab leads with the next event, and its pop-up keeps the rest of the tab.
  ['overview', 'next'],
  ['calendar', 'calendar'],
  ['collateral', 'collateral'],
  ['ticketing', 'ticketing'],
  ['auction', 'auction'],
  ['attendance', 'attendance'],
]);

/**
 * The card one of today's ids opens, bare (`ticketing`) or as the dashboard writes it
 * (`events:ticketing`). Only the first segment after `events:` names the tab, as the
 * sub-tab model reads it. Any other id returns null, which means the page itself.
 */
export const cardForTabId = createTabToCardResolver<EventsCardKey>({
  workspace: 'events',
  tabs: TAB_CARDS,
});
