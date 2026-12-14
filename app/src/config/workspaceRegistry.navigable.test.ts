import { describe, expect, it } from 'vitest';

import { PHIL_NAVIGABLE_SURFACES } from '@features/phil';
import { DONORS_TAB_GROUPS, DONORS_RETIRED_TAB_HOMES } from '@features/donors';
import { TEAM_TAB_GROUPS, RETIRED_TEAM_TAB_HOMES } from '@features/team';
import { EVENT_TAB_GROUPS } from '@features/events';
import { PROGRAM_TAB_GROUPS, PORTFOLIO_TAB_GROUPS } from '@features/programs';
import { FINANCIAL_TAB_GROUPS, RETIRED_FINANCE_TAB_HOMES } from '@features/financials';
import { DISCOVERY_MAP_TAB_GROUPS } from '@features/map';
import { GRANT_PORTFOLIO_SUBTABS } from '@features/grants';
import { SETTINGS_NAV_GROUPS, SETTINGS_REHOMED_PANELS } from '@features/settings';
import { normalizeSpendingPill } from '@lib/financialsNavigate';

import { resolveWorkspaceId } from './workspaceDescriptors';
import { getWorkspaceDescriptor } from './workspaceRegistry';

/**
 * No navigable target lies (DR-010, D1.5b; the program's D3.3).
 *
 * `PHIL_NAVIGABLE_SURFACES` is what Phil's `navigate_user` may stage and what
 * the LAM catalog accepts. Every `<workspace>:<subTab>` entry in it must
 * resolve to a registry body that receives the address (`routeTabId`) AND
 * name a sub-tab that body actually renders. Until 2026-09-02 four entries
 * failed the second half silently: `discovery-map:discovery-map`, `:programs`
 * and `:campaigns` were retired on the client on 2026-08-05, and
 * `programs:outcomes` / `programs:budgets` left the bar on 2026-08-04, so a
 * staged navigation to any of them landed on the workspace default with no
 * error anywhere. This file makes that a red test rather than a quiet clamp.
 *
 * The catalogs are imported through the feature barrels, which is the only
 * import surface the structure gate allows across features.
 */

type Group = { id: string; children: ReadonlyArray<{ id: string }> };

const ids = (groups: ReadonlyArray<Group>) =>
  new Set(groups.flatMap((g) => [g.id, ...g.children.map((c) => c.id)]));

/**
 * Every id a body can open, per workspace. A group id counts because the nav
 * model opens a group on its first child (`programs:campaigns`). Grants adds
 * its off-nav governance lenses because the body keeps them reachable by deep
 * link. Financials accepts a third segment only under `spending`, and only a
 * real pill.
 */
const BODY_SUB_TABS: Record<string, (subTab: string, rest: string[]) => boolean> = {
  donors: (s) => ids(DONORS_TAB_GROUPS).has(s) || s in DONORS_RETIRED_TAB_HOMES,
  team: (s) => ids(TEAM_TAB_GROUPS).has(s) || s in RETIRED_TEAM_TAB_HOMES,
  events: (s) => ids(EVENT_TAB_GROUPS).has(s),
  programs: (s) => ids(PROGRAM_TAB_GROUPS).has(s) || ids(PORTFOLIO_TAB_GROUPS).has(s),
  'discovery-map': (s) => ids(DISCOVERY_MAP_TAB_GROUPS).has(s),
  grants: (s) => (GRANT_PORTFOLIO_SUBTABS as readonly string[]).includes(s),
  financials: (s, rest) => {
    if (!ids(FINANCIAL_TAB_GROUPS).has(s) && !(s in RETIRED_FINANCE_TAB_HOMES)) return false;
    if (rest.length === 0) return true;
    return s === 'spending' && rest.length === 1 && normalizeSpendingPill(rest[0]) === rest[0];
  },
  // A rehomed panel still lands: SettingsView forwards it to the workspace
  // that took the page over (`public-profile` -> the Giving Map composer).
  settings: (s) =>
    SETTINGS_NAV_GROUPS.some((g) => g.items.some((item) => item.panel === s)) ||
    s in SETTINGS_REHOMED_PANELS,
};

const subTargets = PHIL_NAVIGABLE_SURFACES.filter((t) => t.includes(':'));

describe('every navigable <workspace>:<subTab> target is honored by its body', () => {
  it('has sub-addressed targets to check at all', () => {
    expect(subTargets.length).toBeGreaterThan(0);
  });

  it.each(subTargets)('%s reaches a body that receives the address', (target) => {
    const workspaceId = resolveWorkspaceId(target);
    const descriptor = getWorkspaceDescriptor(workspaceId);
    expect(descriptor, `${target} resolves to no body`).toBeDefined();
    expect(descriptor?.params?.(target).routeTabId, `${target} is not handed to its body`).toBe(
      target,
    );
  });

  it.each(subTargets)('%s names a sub-tab its body renders', (target) => {
    const [root, subTab, ...rest] = target.split(':');
    const workspaceId = resolveWorkspaceId(target);
    const accepts = BODY_SUB_TABS[workspaceId];
    expect(
      accepts,
      `${root} has sub-addressed targets but no catalog here; add its tab groups`,
    ).toBeDefined();
    expect(accepts?.(subTab, rest), `${target} is a target its body cannot open`).toBe(true);
  });

  it('no longer carries the ids the client retired', () => {
    for (const stale of [
      'discovery-map:discovery-map',
      'discovery-map:programs',
      'discovery-map:campaigns',
      'programs:outcomes',
      'programs:budgets',
    ]) {
      expect(PHIL_NAVIGABLE_SURFACES, `${stale} is back in the catalog`).not.toContain(stale);
    }
  });

  it('carries the Giving Map tabs a body actually has', () => {
    expect(PHIL_NAVIGABLE_SURFACES).toContain('discovery-map:live-map');
    expect(PHIL_NAVIGABLE_SURFACES).toContain('discovery-map:media-library');
  });
});
