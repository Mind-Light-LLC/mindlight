/**
 * Screen and selection state for the v2 grant workspace.
 *
 * The workspace has two top-level screens: the Portfolio command center and the
 * single-grant workspace. Selecting an application drills into the grant screen;
 * going back returns to the Portfolio. The Portfolio also carries a lens
 * (Applications/Trail, Answer Library, Playbooks, Approvals, Audit) that
 * persists across drill-in and back. Timeline is folded into the Trail board
 * itself (countdown chips + sort by deadline); it is not a separate lens.
 *
 * The selected application hydrates from the `grants:<applicationId>` route
 * param through `parseSelectionFromTab`. The lens is CONTROLLED by the caller
 * since 2026-09-02 (D1.5b): GrantWorkspaceV2 keeps it in `?tab=grants:<lens>`
 * through the shared useWorkspaceSubTabNavModel and passes it in, so a lens
 * survives a bookmark. Uncontrolled (no `lens` option) it falls back to local
 * state, which is what the hook's own tests and any bare mount get.
 */

import { useCallback, useMemo, useState } from 'react';
import { ALL_SUBTABS, DEFAULT_SUBTAB, type PortfolioSubtab } from './portfolio/portfolioNavModel';

export type WorkspaceScreen = 'portfolio' | 'grant';

/**
 * The active portfolio subtab. The `PortfolioLens` name is kept as an alias so the
 * `workspace-v2` barrel and external importers do not break.
 */
export type PortfolioLens = PortfolioSubtab;

export interface GrantWorkspaceState {
  screen: WorkspaceScreen;
  lens: PortfolioLens;
  /** The open application id when on the grant screen; null on the portfolio. */
  selectedApplicationId: string | null;
}

export interface GrantWorkspaceApi extends GrantWorkspaceState {
  setLens: (lens: PortfolioLens) => void;
  openApplication: (applicationId: string) => void;
  backToPortfolio: () => void;
}

const VALID_LENSES: readonly PortfolioLens[] = ALL_SUBTABS;

/**
 * Parse a dashboard tab string into a selected application id. A bare `grants`
 * tab has no selection; `grants:<applicationId>` selects that application.
 *
 * A lens id is NOT an application: until 2026-09-02 `grants:library` (a
 * navigable Phil target) parsed as application "library" and opened the
 * not-found grant screen instead of the Answer Library. The two address forms
 * share one prefix, so the lens vocabulary is excluded here by name.
 */
export function parseSelectionFromTab(tab: string | null | undefined): string | null {
  if (typeof tab !== 'string') return null;
  const [root, rest] = tab.split(':');
  if (root !== 'grants' || !rest) return null;
  const id = rest.trim();
  if (id.length === 0) return null;
  if ((ALL_SUBTABS as readonly string[]).includes(id)) return null;
  return id;
}

export interface UseGrantWorkspaceOptions {
  /** Optional initial tab (e.g. `grants:abc`) to hydrate the selection from. */
  initialTab?: string | null;
  initialLens?: PortfolioLens;
  /** Controlled lens: the caller owns it (GrantWorkspaceV2 keeps it in the URL). */
  lens?: PortfolioLens;
  /** Receives every valid lens change when `lens` is controlled. */
  onLensChange?: (lens: PortfolioLens) => void;
}

export function useGrantWorkspaceV2(options: UseGrantWorkspaceOptions = {}): GrantWorkspaceApi {
  const initialSelected = useMemo(
    () => parseSelectionFromTab(options.initialTab),
    [options.initialTab],
  );
  const [localLens, setLocalLens] = useState<PortfolioLens>(options.initialLens ?? DEFAULT_SUBTAB);
  const controlled = options.lens !== undefined;
  const lens = controlled ? (options.lens as PortfolioLens) : localLens;
  const { onLensChange } = options;
  const [selectedApplicationId, setSelectedApplicationId] = useState<string | null>(
    initialSelected,
  );

  const setLens = useCallback(
    (next: PortfolioLens) => {
      if (!VALID_LENSES.includes(next)) return;
      if (controlled) onLensChange?.(next);
      else setLocalLens(next);
    },
    [controlled, onLensChange],
  );

  const openApplication = useCallback((applicationId: string) => {
    if (typeof applicationId === 'string' && applicationId.trim().length > 0) {
      setSelectedApplicationId(applicationId);
    }
  }, []);

  const backToPortfolio = useCallback(() => {
    setSelectedApplicationId(null);
  }, []);

  const screen: WorkspaceScreen = selectedApplicationId ? 'grant' : 'portfolio';

  return {
    screen,
    lens,
    selectedApplicationId,
    setLens,
    openApplication,
    backToPortfolio,
  };
}
