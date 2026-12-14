/**
 * Sub-tabs deferred from primary workspace navigation.
 * Implementations stay in place; we only hide nav entries and clamp active tab
 * so users land on supported surfaces. Re-enable by removing ids from the list.
 */
export type WorkspaceDeferredModule =
  | 'financials'
  | 'grants'
  | 'programs'
  | 'campaigns'
  | 'discovery-map'
  | 'donors'
  | 'events'
  | 'team'
  | 'verification';

export const WORKSPACE_DEFERRED_SUB_TABS: Record<WorkspaceDeferredModule, readonly string[]> = {
  /**
   * Finance has five primary pills: Overview, Money In, Funds, Spending,
   * Reporting. Former deferred sub-tabs (`payouts`, `receipts`, `mappings`,
   * `reports`, `receivables`, `goals`) were removed from the catalog; old deep
   * links still resolve through RETIRED_FINANCE_TAB_HOMES.
   */
  financials: [],
  /**
   * Nothing deferred. Since 2026-09-02 (D1.5b) GrantWorkspaceV2 routes its
   * portfolio lens through useWorkspaceSubTabNavModel like every other body,
   * so this entry IS consulted now; the v2 ids are applications, library,
   * playbooks, plus the off-nav governance lenses approvals and audit, which
   * stay reachable by deep link without appearing in the bar. Unbuilt v2
   * surfaces show honest empty-state shells rather than being hidden here.
   */
  grants: [],
  /** All four surfaced: workspaces (directory), campaigns, outcomes, budgets. */
  programs: [],
  /** Anchor: campaign overview / card grid. Former deferred sub-tabs removed. */
  campaigns: [],
  /** Discovery Map editor: overview, programs, campaigns — all three live. */
  'discovery-map': [],
  /**
   * The three bodies that joined the shared nav model on 2026-09-02 (D1.5b).
   * Nothing is deferred on any of them; the entries exist so the hook has one
   * lookup for every workspace and a module name is a type error when it is
   * not a real workspace.
   */
  donors: [],
  events: [],
  team: [],
  /** Compliance opens on Federal filing. Nothing in the bar is deferred. */
  verification: [],
};

type AnyTabGroup = { id: string; children: Array<{ id: string }> };

export function filterDeferredSubTabs<T extends AnyTabGroup>(
  groups: T[],
  deferredIds: readonly string[],
): T[] {
  return groups
    .map((g) => ({
      ...g,
      children: g.children.filter((c) => !deferredIds.includes(c.id)),
    }))
    .filter((g) => g.children.length > 0);
}

export function firstVisibleSubTabId(groups: Array<{ children: Array<{ id: string }> }>): string {
  return groups[0]?.children[0]?.id ?? '';
}

export function clampActiveSubTab(
  active: string,
  visibleGroups: Array<{ id?: string; children: Array<{ id: string }> }>,
  /**
   * Retired id -> the surface that absorbed it. Consulted before the generic
   * fallback so a held deep link lands where its work actually moved. Without
   * it every retired link resolves to the first visible tab, which is
   * technically not a 404 and useless to someone who bookmarked their payouts.
   * A mapping whose target is itself hidden is ignored, so a stale entry
   * degrades to the old behaviour rather than to a blank surface.
   */
  retiredHomes?: Readonly<Record<string, string>>,
  /**
   * Ids that are valid destinations without appearing in the nav. Grants keeps
   * its governance lenses (approvals, audit) reachable by deep link only, and
   * clamping those to the first visible tab would turn `grants:audit` into the
   * Timeline board. Checked after the visible ids and before any fallback.
   */
  offNavIds?: readonly string[],
): string {
  const visibleIds = new Set(visibleGroups.flatMap((g) => g.children.map((c) => c.id)));
  if (visibleIds.has(active)) return active;
  if (offNavIds?.includes(active)) return active;
  // A group id is a destination too: Phil's catalog addresses
  // `programs:campaigns`, which is the Campaigns GROUP, and a group opens on
  // its first child exactly as clicking its pill does.
  const group = visibleGroups.find((g) => g.id === active);
  if (group && group.children.length > 0) return group.children[0].id;
  const home = retiredHomes?.[active];
  if (home && visibleIds.has(home)) return home;
  const fallback = firstVisibleSubTabId(visibleGroups);
  return fallback || active;
}

/** Hide grouped nav when there is only one reachable sub-tab. */
export function shouldShowWorkspaceSubTabNav(
  visibleGroups: Array<{ children: Array<{ id: string }> }>,
): boolean {
  const total = visibleGroups.reduce((n, g) => n + g.children.length, 0);
  if (total <= 1) return false;
  if (visibleGroups.length > 1) return true;
  return total > 1;
}
