import { NAV_ITEMS } from '@features/phil';
import { normalizeDashboardTab } from './dashboardTabs';

const SKIP_TAB_IDS = new Set(['platform-admin', 'client-portal']);

/** Tabs always merged into restricted volunteer/staff lists (sidebar + route clamp). */
const IMPLICIT_TAB_IDS = ['settings', 'home'] as const;

/**
 * Nav-hidden tabs that stay admin-assignable (founder decisions 2026-06-10 and
 * 2026-07-13): events left the workspace nav, but its destination remains
 * routable and admins can still grant restricted staff access to it. Donors is
 * nav-visible again; it stays listed so a future re-hide keeps existing staff
 * assignments intact. Volunteers left this set on 2026-08-12 when it folded
 * into the Team workspace; stored 'volunteers' grants normalize to `team` via
 * normalizeDashboardTab, so old assignments keep admitting their holders.
 */
const ASSIGNABLE_WHILE_HIDDEN_TAB_IDS = new Set(['donors', 'events']);

export type AssignableDashboardTabMeta = {
  id: string;
  label: string;
};

export function mergeImplicitDashboardTabs(tabIds: string[]): string[] {
  const next = new Set(tabIds.map((id) => String(id)));
  for (const id of IMPLICIT_TAB_IDS) {
    next.add(id);
  }
  return [...next];
}

export function stripImplicitDashboardTabs(tabIds: string[]): string[] {
  const implicit = new Set<string>(IMPLICIT_TAB_IDS as readonly string[]);
  return tabIds.filter((id) => !implicit.has(id));
}

/** Sidebar assigns workspace sections from main nav (featured + workspace items). */
export function getAssignableDashboardTabs(): AssignableDashboardTabMeta[] {
  return NAV_ITEMS.filter(
    (item) =>
      (!item.hidden || ASSIGNABLE_WHILE_HIDDEN_TAB_IDS.has(item.id)) && !SKIP_TAB_IDS.has(item.id),
  ).map((item) => ({
    id: item.id,
    label: item.label,
  }));
}

export function normalizeStaffDashboardAllowlist(raw: string[]): string[] {
  const picked = raw.filter((id) => typeof id === 'string' && id.trim().length > 0).map(String);
  const base = picked.length > 0 ? picked : ['phil'];
  return mergeImplicitDashboardTabs(base);
}

/**
 * Whether active tab root id is allowed under a restricted list (implicit tabs
 * included). Both sides normalize through `normalizeDashboardTab` so stored DB
 * allowlists carrying legacy roots (`overview`, `trail`) still admit Home.
 */
export function isDashboardTabAllowed(activeTab: string, allowedTabs: string[]): boolean {
  const root = normalizeDashboardTab(activeTab).split(':')[0];
  return allowedTabs.some((tab) => normalizeDashboardTab(tab).split(':')[0] === root);
}
