/**
 * Today's Grants addresses, mapped to the card whose pop-up opens them, so every old link
 * keeps working (workspace-card-grid/spec.md, "The page"). The addresses stay the link
 * vocabulary: Phil's navigation catalog and its Edge mirror do not change. Pure.
 */
import type { WORKSPACE_CARD_KEYS } from '@api';
import { ALL_SUBTABS, type PortfolioSubtab } from '../workspace-v2/portfolio/portfolioNavModel';
import { parseSelectionFromTab } from '../workspace-v2/useGrantWorkspaceV2';
import { parseStageFromTab } from '../workspace-v2/useGrantStageAddress';
import type { GrantStage } from '../workspace-v2/grant/grantStageModel';

/** A card the Grants page can hold, from the closed catalog. */
export type GrantsCardKey = (typeof WORKSPACE_CARD_KEYS)['grants'][number];

/** The card a link opens, and the application inside it when the link names one. */
export interface GrantsCardLink {
  card: GrantsCardKey;
  /** Set for `grants:<applicationId>`: the pop-up opens on that application. */
  applicationId: string | null;
  /** The stage it opens at. Null means the application's default stage. */
  stage: GrantStage | null;
}

/** Each lens of today's tab bar, and the card whose pop-up now holds its body. */
const LENS_CARDS: Readonly<Record<PortfolioSubtab, GrantsCardKey>> = {
  applications: 'applications',
  library: 'library',
  playbooks: 'playbooks',
  discover: 'matches',
  approvals: 'approvals',
  audit: 'audit',
};

/**
 * Phil describes a stage in general as `grants:application:<stage>`, marked not navigable.
 * It names no application, so it opens the page rather than a grant that does not exist.
 */
const STAGE_DESCRIPTION = 'application';

function isLens(value: string | undefined): value is PortfolioSubtab {
  return value !== undefined && (ALL_SUBTABS as readonly string[]).includes(value);
}

/**
 * The card one of today's ids opens: a lens (`library` or `grants:library`) or an
 * application (`grants:<applicationId>`, optionally `:<stage>`). An application opens in
 * the `draft` card's pop-up, which is the application screen. Any other id, a bare
 * `grants` included, returns null, which means the page itself.
 */
export function cardForTabId(tabId: string | null | undefined): GrantsCardLink | null {
  if (typeof tabId !== 'string') return null;
  const parts = tabId.split(':').map((part) => part.trim());
  const named = parts.length === 1 ? parts[0] : parts[0] === 'grants' ? parts[1] : undefined;
  if (isLens(named)) return { card: LENS_CARDS[named], applicationId: null, stage: null };
  const applicationId = parseSelectionFromTab(tabId);
  if (!applicationId || applicationId === STAGE_DESCRIPTION) return null;
  return { card: 'draft', applicationId, stage: parseStageFromTab(tabId) };
}
