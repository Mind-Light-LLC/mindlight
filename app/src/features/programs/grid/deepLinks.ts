/**
 * Today's Programs tab ids, mapped to the card whose pop-up opens them, so every old link
 * keeps working (workspace-card-grid/spec.md, "The page"). The ids stay the link vocabulary:
 * Phil's navigation catalog and its Edge mirror do not change. Pure.
 */
import type { WORKSPACE_CARD_KEYS } from '@api';
import { createTabToCardResolver } from '@lib/workspaceGrid';

/** A card the Programs page can hold, from the closed catalog. */
export type ProgramsCardKey = (typeof WORKSPACE_CARD_KEYS)['programs'][number];

/** Each of today's tab ids, and the card whose pop-up now holds its body. */
const TAB_CARDS: ReadonlyMap<string, ProgramsCardKey> = new Map<string, ProgramsCardKey>([
  ['directory', 'directory'],
  ['templates', 'templates'],
  ['enrolled', 'enrolled'],
  // The Enrolled body's spreadsheet import. pages.md gives imports to Sign-ups to place.
  ['import', 'intake'],
  ['portfolio', 'portfolio'],
  ['people', 'people'],
  // The Campaigns group. A bare `campaigns` has always opened its Overview.
  ['campaigns', 'campaigns'],
  ['overview', 'campaigns'],
  ['case-builder', 'campaigns.case-builder'],
  ['quiet-phase', 'campaigns.quiet-phase'],
  ['timeline', 'campaigns.timeline'],
]);

/**
 * The card one of today's ids opens, bare (`enrolled`) or as the dashboard writes it
 * (`programs:enrolled`). Only the first segment after `programs:` names the tab, as the
 * sub-tab model reads it. Any other id returns null, which means the page itself.
 */
export const cardForTabId = createTabToCardResolver<ProgramsCardKey>({
  workspace: 'programs',
  tabs: TAB_CARDS,
});
