// Phil is the signed-in home (2026-10-04); it replaced Home, the converged
// landing confirmed 2026-06-10, which stays one click away in the rail's More
// group. A persisted localStorage tab or a `?tab=` address still wins for
// returning users. This is the one normalization choke point shared by
// localStorage reads, setActiveTab, and auth handoffs.
export const DEFAULT_DASHBOARD_TAB = 'phil';

/**
 * The two addresses team chat answered to while it was a Team sub-tab. It left
 * Team on 2026-10-31 and became the Team Chat workspace on 2026-11-16 (founder
 * direction), so a bookmark, a stored tab or Phil's `team:chat` navigate target
 * opens the chat instead of Team's default tab.
 */
const TEAM_CHAT_ALIAS_TAB_IDS = new Set(['team:chat', 'team:conversations']);

/**
 * Canonical room keys and aliases across all six stakeholder disciplines
 * (`STAKEHOLDER_CARD_CATALOG`) that render through `StakeholderWorkspaceSurface`
 * rather than a legacy nonprofit `WorkspaceDescriptor`.
 */
export const STAKEHOLDER_WORKSPACE_TAB_IDS: ReadonlySet<string> = new Set([
  // Board Members
  'fiduciary',
  'audit-review',
  'packets',
  'resolutions',
  'fiduciary-log',
  'board-overview',
  'cash-runway',
  'committees',
  // Foundations
  'rfps',
  'grantees',
  'drawdowns',
  'compliance-standing',
  'site-visits',
  'citation-trail',
  'reports',
  'portfolio',
  // Corporate CSR
  'giving',
  'volunteering',
  'impact-proof',
  'vetting',
  'receipts',
  'channels',
  'csr-overview',
  'matching-pool',
  'team-shifts',
  // Donors & Volunteers
  'tax-receipts',
  'impact-updates',
  'wallet-pass',
  'my-giving',
  'volunteer-shifts',
  // Beneficiaries
  'pantry',
  'appointments',
  'documents',
  'my-benefits',
  'food-pantry',
  'family-services',
  // Charities room aliases
  'finances',
  'compliance',
]);

export function isKnownStakeholderWorkspaceTab(tab?: string | null): boolean {
  const trimmed = tab?.trim() ?? '';
  if (!trimmed) return false;
  if (
    trimmed.startsWith('custom:') ||
    trimmed.startsWith('custom-store:') ||
    trimmed.startsWith('stakeholder-store:')
  ) {
    return trimmed.split(':')[1]?.trim().length > 0;
  }
  const root = trimmed.split(':')[0] ?? '';
  return STAKEHOLDER_WORKSPACE_TAB_IDS.has(root);
}

export function normalizeDashboardTab(tab?: string | null): string {
  const trimmedTab = tab?.trim();

  if (!trimmedTab) {
    return DEFAULT_DASHBOARD_TAB;
  }

  // Legacy Team sub-tab removed with the old org chart builder.
  if (trimmedTab === 'team:structure') {
    return 'team';
  }

  // Team chat is its own workspace (2026-11-16): its old Team sub-tab
  // addresses, which Phil's navigate catalog still stages, land there.
  if (TEAM_CHAT_ALIAS_TAB_IDS.has(trimmedTab)) {
    return 'team-chat';
  }

  // Chats workspace removed under D-2026-12-09b: stored tabs, bookmarks, and
  // legacy callers targeting `chats` or `chats:*` forward to Home's approval
  // ledger (`home:phil`) rather than a removed workspace.
  if (trimmedTab === 'chats' || trimmedTab.startsWith('chats:')) {
    return 'home:phil';
  }

  return trimmedTab;
}

export function getDashboardTabKey(tab?: string | null): string {
  return normalizeDashboardTab(tab).split(':')[0];
}

export function isDefaultDashboardTab(tab?: string | null): boolean {
  return getDashboardTabKey(tab) === DEFAULT_DASHBOARD_TAB;
}

/**
 * The ONE URL search param that addresses a dashboard view (DR-010, cell
 * D1.5b). Its value is a dashboard tab id in the same `<tab>` or
 * `<tab>:<subTab>` form Phil's navigate catalog and the boot deep links use:
 * `?tab=donors:segments`, `?tab=verification`. The shell mirrors the root
 * workspace into it and reads it back at boot; every workspace body keeps its
 * active sub-tab in it through `useWorkspaceSubTabNavModel`.
 *
 * Until 2026-09-02 three models coexisted (Donors wrote `?dtab=<subTab>`,
 * Events wrote localStorage, Grants held memory) and only Donors survived a
 * bookmark, and even that one only when localStorage happened to hold the
 * same root workspace. Qualifying the value with the workspace is what stops a
 * Donors `directory` bookmark from opening Team's `directory` sub-tab.
 */
export const DASHBOARD_TAB_PARAM = 'tab';

/** The dashboard address a URL carries, or null when it carries none. */
export function readDashboardTabParam(
  search: URLSearchParams | string | null | undefined,
): string | null {
  if (search === null || search === undefined) return null;
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const raw = params.get(DASHBOARD_TAB_PARAM)?.trim();
  return raw ? raw : null;
}

/**
 * Whether the shell should write `activeTab` into `?tab=`.
 *
 * It writes when the ROOT workspace changed (the rail moved) and whenever the
 * address carries a sub-tab (a Phil navigate or a boot deep link). It leaves a
 * bare root alone over a URL that already names a sub-tab of that same
 * workspace: that sub-tab was chosen by the user through the nav hook, which
 * owns it, and writing the bare root back would erase their choice.
 */
export function shouldMirrorDashboardTab(urlTab: string | null, activeTab: string): boolean {
  if (!activeTab) return false;
  if (urlTab === activeTab) return false;
  if (getDashboardTabKey(urlTab) !== getDashboardTabKey(activeTab)) return true;
  return activeTab.includes(':');
}
