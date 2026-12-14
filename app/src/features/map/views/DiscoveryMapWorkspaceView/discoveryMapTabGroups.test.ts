import { describe, expect, it } from 'vitest';
import { clampActiveSubTab } from '@config/workspaceDeferredSubTabs';
import {
  DISCOVERY_MAP_DEFAULT_SUBTAB,
  DISCOVERY_MAP_TAB_GROUPS,
  type DiscoveryMapSubTab,
} from './discoveryMapTabGroups';

const subTabIds = (): DiscoveryMapSubTab[] =>
  DISCOVERY_MAP_TAB_GROUPS.flatMap((g) => g.children.map((c) => c.id));

describe('discoveryMapTabGroups', () => {
  it('lists Live Map, Public Profile and Media Library', () => {
    // Media Library added 2026-08-26: most of what an organization has pictures
    // of never reaches the public profile, so filing it under that tab would be
    // a lie about where it goes.
    expect(subTabIds()).toEqual(['live-map', 'public-profile', 'media-library']);
  });

  it('headlines all three tabs, with no wrapper category over them', () => {
    // Changed 2026-08-05, founder direction: "Overview" was a category label over a
    // category of one. Each tab is now its own primary group.
    expect(DISCOVERY_MAP_TAB_GROUPS.map((g) => g.id)).toEqual([
      'live-map',
      'public-profile',
      'media-library',
    ]);
    expect(DISCOVERY_MAP_TAB_GROUPS.map((g) => g.label)).toEqual([
      'Live Map',
      'Public Profile',
      'Media Library',
    ]);
    expect(DISCOVERY_MAP_TAB_GROUPS.find((g) => g.id === 'overview')).toBeUndefined();
  });

  it('gives each group exactly one child, so no second nav row renders', () => {
    // GroupedTabNav shows the sub-row only when the active group has more than one child.
    for (const group of DISCOVERY_MAP_TAB_GROUPS) {
      expect(group.children).toHaveLength(1);
      expect(group.children[0]?.id).toBe(group.id);
    }
  });

  it('no longer offers Appearance, Programs or Campaigns as tabs', () => {
    // Appearance removed 2026-08-05, founder direction: AppearanceSection moved
    // inside the Public Profile composer. Programs and Campaigns removed the same
    // day: a program or campaign is created in its own workspace, and here they
    // are composer blocks, not tabs.
    const ids: string[] = subTabIds();
    expect(ids).not.toContain('discovery-map');
    expect(ids).not.toContain('programs');
    expect(ids).not.toContain('campaigns');
  });

  it('clamps a stored retired id to Live Map so saved deep links still resolve', () => {
    // The retired ids left the DiscoveryMapSubTab union on 2026-09-01. A deep link
    // or stored preference that still carries one is a plain string at runtime, and
    // the nav model runs it through clampActiveSubTab, which lands on the first
    // visible tab rather than on a surface that no longer renders.
    for (const retired of ['discovery-map', 'programs', 'campaigns']) {
      expect(clampActiveSubTab(retired, DISCOVERY_MAP_TAB_GROUPS)).toBe('live-map');
    }
    for (const live of subTabIds()) {
      expect(clampActiveSubTab(live, DISCOVERY_MAP_TAB_GROUPS)).toBe(live);
    }
  });

  it('opens on the live globe', () => {
    expect(DISCOVERY_MAP_DEFAULT_SUBTAB).toBe('live-map');
    expect(subTabIds()[0]).toBe(DISCOVERY_MAP_DEFAULT_SUBTAB);
  });
});
