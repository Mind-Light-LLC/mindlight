/**
 * Today's Team tab ids, mapped to the card whose pop-up will hold that tab, so every old
 * link keeps working (workspace-card-grid/spec.md, "The page"). The ids stay the link
 * vocabulary: Phil's navigation catalog and its Edge mirror do not change. Pure.
 */
import { createTabToCardResolver } from '@lib/workspaceGrid';

/**
 * The cards the Team page holds. Stated here until the shared catalog (`WORKSPACE_CARD_KEYS`
 * in `@api`) carries a `team` list, which the screens cell adds.
 */
export const TEAM_CARD_KEYS = [
  'board',
  'routing',
  'staff',
  'volunteers',
  'opportunities',
  'field-reports',
  'leadership',
] as const;

export type TeamCardKey = (typeof TEAM_CARD_KEYS)[number];

/** Each of today's tab ids (`teamTabGroups.ts`), and the card whose pop-up holds its body. */
const TAB_CARDS: ReadonlyMap<string, TeamCardKey> = new Map<string, TeamCardKey>([
  ['directory', 'staff'],
  // The Volunteers group. Overview and People are two bodies of one card.
  ['vol-overview', 'volunteers'],
  ['vol-people', 'volunteers'],
  ['vol-opportunities', 'opportunities'],
  // The Approvals group.
  ['field-reports', 'field-reports'],
  ['routing', 'routing'],
  ['board', 'board'],
]);

/**
 * The card one of today's ids opens, bare (`routing`) or as the dashboard writes it
 * (`team:routing`). Only the first segment after `team:` names the tab, as the sub-tab model
 * reads it. Any other id returns null, which means the page itself. A retired id
 * (`RETIRED_TEAM_TAB_HOMES`) is resolved to its home before it reaches here.
 */
export const cardForTabId = createTabToCardResolver<TeamCardKey>({
  workspace: 'team',
  tabs: TAB_CARDS,
});
