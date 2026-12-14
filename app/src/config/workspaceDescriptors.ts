import type React from 'react';

import {
  PROGRAM_WORKSPACE_TAB_PREFIX,
  parseProgramIdFromWorkspaceTab,
} from '@lib/programWorkspace.constants';

/**
 * The workspace registry: what a workspace IS, declared instead of hand-mounted.
 *
 * Before this, `DashboardViewManager` routed every workspace through one switch
 * with 18 arms, and adding a workspace meant writing a mount, an error-boundary
 * name, and a prop list into that switch by hand. The switch was that wide
 * because every body took a different prop list. Phase 1 fixed the cause by
 * moving the workspace payload into `WorkspaceDataContext`, so the bodies'
 * signatures converged and this file became possible.
 *
 * ── WHAT A DESCRIPTOR DOES NOT CARRY, AND WHY ───────────────────────────────
 *
 * It does not carry data. Bodies read `useWorkspaceData()`. If a descriptor
 * grew a data field we would be back to per-workspace prop adapters, which is
 * the same switch wearing a hat.
 *
 * It does not carry access control. `resolveAccessDenial` runs before any of
 * this, because "may the viewer open it" is a different decision from "which
 * body renders", and interleaving them is how a routing regression hides
 * behind a gate.
 *
 * ── THE TWO THINGS THAT LEGITIMATELY VARY ───────────────────────────────────
 *
 * 1. ROUTE PARAMS. Four tab ids carry a parameter: `settings:<panel>`,
 *    `grants:<applicationId>`, `programs:workspace:<programId>`, and the home
 *    aliases. `params` derives them from the raw tab id, declared next to the
 *    workspace instead of as an if-branch above the switch.
 *
 * 2. SHELL WIRING. `setActiveTab`, event selection, `navigate` and the lazily
 *    supplied EventManager module are orchestration the dashboard owns, not
 *    workspace data. `shellProps` maps the shell bag to what this body wants.
 *    Most workspaces map nothing; Events maps six, and that concentration is
 *    the honest signal of where the remaining coupling lives.
 *
 * ── LAZY BODIES ARE LOAD-BEARING, NOT AN OPTIMISATION ───────────────────────
 *
 * `features/financials/tabs/OverviewTab` and `grants/workspace-v2` both import
 * back into `@components/dashboard`. A registry that imported feature barrels
 * statically would close that loop and recreate the import cycle that blanked
 * every page in production on 2026-08-03. `React.lazy` defers the edge to
 * render time and breaks it. Keep every body lazy.
 */

/** The dashboard shell's own state, offered to bodies that need orchestration. */
export interface WorkspaceShellBag {
  setActiveTab: (tabId: string) => void;
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  handleEventPhotoUpload: (file: unknown, eventId: string) => void;
  navigate: (to: unknown) => void;
  donations: unknown[];
}

export interface WorkspaceDescriptor {
  /** Canonical tab id. */
  id: string;
  /** Name shown by the error boundary when this body throws. */
  boundary: string;
  /** Offer a retry affordance on the boundary (refetchable surfaces). */
  retryable?: boolean;
  /**
   * Lazy body. Never a static import: see the cycle note above.
   *
   * The prop type is permissive on purpose. Bodies are heterogeneous BY DESIGN
   * here (Home takes `setActiveTab`, Settings takes `initialPanel`, Events
   * takes six shell props, most take none) and the registry's whole job is to
   * mount them uniformly. A stricter shape would force each entry to be cast at
   * the point of declaration, which is noise that hides nothing: the real
   * contract lives in each body's own props type, which still typechecks
   * normally at its definition.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- heterogeneous bodies behind one mount; see above
  body: React.LazyExoticComponent<React.ComponentType<any>>;
  /** Derive route parameters from the raw tab id. */
  params?: (tabId: string) => Record<string, unknown>;
  /** Pick what this body needs out of the shell bag. */
  shellProps?: (shell: WorkspaceShellBag) => Record<string, unknown>;
}

/**
 * Defensive legacy workspace aliases resolving retired tab ids (`trail`, `tasks`,
 * `board`) to live workspace descriptors (`home`, `team`) so stale deep links
 * never fall through to Module Not Found.
 */
export const WORKSPACE_ALIASES: Record<string, string> = {
  trail: 'home',
  tasks: 'home',
  board: 'team',
};

/** Prefix routes, checked in order before the exact-id lookup. */
export const WORKSPACE_PREFIX_ROUTES: ReadonlyArray<{ prefix: string; id: string }> = [
  { prefix: 'settings:', id: 'settings' },
  { prefix: 'grants:', id: 'grants' },
];

/**
 * Resolve a raw tab id to the descriptor id that should render it.
 *
 * Pure and exported so every routing rule can be tested without mounting a
 * React tree.
 *
 * The program-workspace check comes first AND asks the real parser rather than
 * matching the prefix, because they disagree on one input: a bare
 * `programs:workspace:` with no id parses to null, and the old switch let that
 * fall through to the not-found panel rather than opening a scoped workspace
 * with `programId: null`. A prefix-only match would silently change that.
 *
 * Any other `<workspace>:<subTab>` address resolves to its workspace (D1.5b).
 * Until 2026-09-02 only `settings:` and `grants:` did, so a Phil target such
 * as `team:directory` or `donors:segments`, and every `?tab=` bookmark below
 * a workspace, rendered the not-found panel: the address form the catalog
 * advertised for every workspace was routable for two. The root is aliased
 * like a bare id (`volunteers:vol-people` lands on Team).
 */
export function resolveWorkspaceId(tabId: string): string {
  if (!tabId) return 'home';
  if (WORKSPACE_ALIASES[tabId]) return WORKSPACE_ALIASES[tabId];
  if (tabId.startsWith(PROGRAM_WORKSPACE_TAB_PREFIX)) {
    return parseProgramIdFromWorkspaceTab(tabId) !== null ? 'programs' : tabId;
  }
  for (const route of WORKSPACE_PREFIX_ROUTES) {
    if (tabId.startsWith(route.prefix)) return route.id;
  }
  const root = tabId.split(':')[0];
  if (root !== tabId && root.length > 0) return WORKSPACE_ALIASES[root] ?? root;
  return tabId;
}
