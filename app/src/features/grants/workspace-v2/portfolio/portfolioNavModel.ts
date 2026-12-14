import { CalendarClock, BookMarked, NotebookPen, Telescope } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { GRANTS_ACCENT } from '../grantWorkspaceTokens';

// Keep destination keys stable so saved workspace links continue to resolve.
export type PortfolioGroup = 'timeline' | 'library' | 'guide';

export type PortfolioSubtab =
  // timeline (capability-gated Discover joins here when grants.discover_tab is granted)
  | 'applications' // the board (existing key kept so deep links keep working)
  | 'discover'
  // answer library
  | 'library' // Answer Library (existing key kept to preserve deep behavior)
  | 'playbooks'
  // governance: still valid destinations, no longer primary nav
  | 'approvals'
  | 'audit';

/** Every valid subtab, for state validation in the workspace hook. */
export const ALL_SUBTABS: readonly PortfolioSubtab[] = [
  'applications',
  'library',
  'playbooks',
  'discover',
  'approvals',
  'audit',
];

/**
 * Subtabs that stay reachable but are deliberately absent from the primary nav.
 * The Timeline lens links to these below the board, so governance is one click
 * away without being a peer of the work.
 */
export const GOVERNANCE_SUBTABS: readonly PortfolioSubtab[] = ['approvals', 'audit'];

/** Human labels for every subtab, including the ones off the nav. */
export const SUBTAB_LABELS: Record<PortfolioSubtab, string> = {
  applications: 'Overview',
  library: 'Answer Library',
  playbooks: 'Grant Guide',
  discover: 'Discover',
  approvals: 'Approvals',
  audit: 'Audit log',
};

/** Default landing subtab (the Timeline board). */
export const DEFAULT_SUBTAB: PortfolioSubtab = 'applications';

/** The first subtab shown when a primary group is selected. */
export const GROUP_DEFAULT_SUBTAB: Record<PortfolioGroup, PortfolioSubtab> = {
  timeline: 'applications',
  library: 'library',
  guide: 'playbooks',
};

/** GroupedTabNav-compatible shapes (mirrors that component's internal types). */
export interface PortfolioTabChild {
  id: PortfolioSubtab;
  label: string;
  icon: LucideIcon;
}
export interface PortfolioTabGroup {
  id: PortfolioGroup;
  label: string;
  icon: LucideIcon;
  color: string;
  children: PortfolioTabChild[];
}

/**
 * Who is carrying which grant, on one shared month axis. A single child so
 * GroupedTabNav never shows a phantom sub-row; the by-person / by-grant switch
 * lives inside the board, where it belongs.
 */
const TIMELINE: PortfolioTabGroup = {
  id: 'timeline',
  label: 'Overview',
  icon: CalendarClock,
  color: GRANTS_ACCENT,
  children: [{ id: 'applications', label: 'Overview', icon: CalendarClock }],
};

const LIBRARY: PortfolioTabGroup = {
  id: 'library',
  label: 'Answer Library',
  icon: BookMarked,
  color: GRANTS_ACCENT,
  children: [{ id: 'library', label: 'Answer Library', icon: BookMarked }],
};

const GUIDE: PortfolioTabGroup = {
  id: 'guide',
  label: 'Grant Guide',
  icon: NotebookPen,
  color: GRANTS_ACCENT,
  children: [{ id: 'playbooks', label: 'Grant Guide', icon: NotebookPen }],
};

const TIMELINE_WITH_DISCOVER: PortfolioTabGroup = {
  id: 'timeline',
  label: 'Overview',
  icon: CalendarClock,
  color: GRANTS_ACCENT,
  children: [
    { id: 'applications', label: 'Overview', icon: CalendarClock },
    { id: 'discover', label: 'Discover', icon: Telescope },
  ],
};

export interface BuildPortfolioTabGroupsOptions {
  discoverEnabled?: boolean;
}

export const GRANTS_DISCOVER_TAB_CAPABILITY = 'grants.discover_tab' as const;

export interface GrantsDiscoverTabGateInput {
  userCapabilities?: readonly string[] | null;
  teamMemberCapabilities?: readonly string[] | null;
  explicitOverride?: boolean;
}

/** Dark by default under D-2026-10-06a until `'grants.discover_tab'` or override turns it on. */
export function isGrantsDiscoverTabEnabled(input: GrantsDiscoverTabGateInput = {}): boolean {
  if (input.explicitOverride === true) return true;
  if (input.explicitOverride === false) return false;
  return Boolean(
    input.userCapabilities?.includes(GRANTS_DISCOVER_TAB_CAPABILITY) ||
    input.teamMemberCapabilities?.includes(GRANTS_DISCOVER_TAB_CAPABILITY),
  );
}

export function readCapabilityList(value: unknown): string[] | null {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : null;
}

/** Build the primary portfolio tab groups, gating Discover behind per-org capability enablement. */
export function buildPortfolioTabGroups(
  options: BuildPortfolioTabGroupsOptions = {},
): PortfolioTabGroup[] {
  return options.discoverEnabled
    ? [TIMELINE_WITH_DISCOVER, LIBRARY, GUIDE]
    : [TIMELINE, LIBRARY, GUIDE];
}
