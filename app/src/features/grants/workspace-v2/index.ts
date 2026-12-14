/**
 * @module features/grants/workspace-v2
 *
 * The v2 grant workspace (Paper and Ink). This barrel is the ONLY import surface
 * for the new tree; the grants feature-root `index.ts` re-exports
 * `GrantWorkspaceV2` from here as `GrantsView` (the cutover). Cross-tree imports
 * inside `workspace-v2/` go through the sub-barrels (portfolio, grant); nothing
 * reaches into another folder's internals. The retired timeline, people and
 * calendar lenses are gone: the Grants room is the V8 card grid.
 */

export { default as GrantWorkspaceV2 } from './GrantWorkspaceV2';

export { useGrantWorkspaceV2, parseSelectionFromTab } from './useGrantWorkspaceV2';
/**
 * Every valid portfolio lens (on-nav and the off-nav governance pair), exported
 * so `workspaceRegistry.navigable.test.ts` can hold every `grants:<lens>` Phil
 * target to a lens this body renders.
 */
export { ALL_SUBTABS as GRANT_PORTFOLIO_SUBTABS } from './portfolio/portfolioNavModel';

export {
  GRANT_WORKSPACE_TOKENS,
  GRANTS_ACCENT,
  ICON_RECOLOR,
  ICON_INK,
  ICON_BRONZE,
  URGENT,
  URGENT_SOFT,
  URGENT_BORDER,
  SECTION_STATUS_COLORS,
  grantsGlass,
  WARM_PAPER_ROOT_PROPS,
} from './grantWorkspaceTokens';

export { openPhilGrantDraft } from './openPhilGrantDraft';

export { openPhilGrantDiscovery } from './openPhilGrantDiscovery';

export { usePortfolioData } from './hooks/usePortfolioData';
