import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '../../../shell/navigation';
import {
  isValidNavigateTarget,
  LAM_NAVIGATE_MODE_KEYS,
  LAM_NAVIGATE_TARGETS,
  navigateTargetRoot,
} from './navigation';

describe('LAM navigate catalog', () => {
  it('excludes the pre-launch Impact workspace (launch blocker B4)', () => {
    // Impact ships fabricated content, is config-hidden in the nav, and its
    // route renders an honest placeholder. Phil must not be able to route into
    // it, so `impact` is dropped from the navigate catalog even though it still
    // exists (present-but-hidden) in NAV_ITEMS.
    expect(LAM_NAVIGATE_MODE_KEYS.has('impact')).toBe(false);
    expect(isValidNavigateTarget('impact')).toBe(false);
    expect(isValidNavigateTarget(' impact ')).toBe(false);
  });

  it('still routes to live workspaces', () => {
    expect(isValidNavigateTarget('phil')).toBe(true);
    expect(isValidNavigateTarget('grants')).toBe(true);
    expect(isValidNavigateTarget('programs')).toBe(true);
  });

  it('rejects unknown targets', () => {
    expect(isValidNavigateTarget('totally-not-a-tab')).toBe(false);
    expect(isValidNavigateTarget('')).toBe(false);
  });

  it('routes to sections by their `<tab>:<section>` deep-link address', () => {
    // Track A5. The workspace is not URL-routed; `<tab>:<section>` is the
    // dashboard's own address form, which DashboardViewManager and
    // dispatchDashboardSettingsNavigation have always understood.
    expect(isValidNavigateTarget('settings:giving')).toBe(true);
    expect(isValidNavigateTarget('settings:security')).toBe(true);
    expect(isValidNavigateTarget('financials:spending')).toBe(true);
    expect(isValidNavigateTarget('grants:library')).toBe(true);
  });

  it('rejects a section that does not exist, even under a real tab', () => {
    expect(isValidNavigateTarget('grants:not-a-section')).toBe(false);
    expect(isValidNavigateTarget('settings:not-a-panel')).toBe(false);
  });

  it('accepts open_record UUID deep-links for grant applications and program workspaces only', () => {
    const recordId = '4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88';
    expect(isValidNavigateTarget(`grants:${recordId}`)).toBe(true);
    expect(isValidNavigateTarget(`programs:workspace:${recordId}`)).toBe(true);
    expect(isValidNavigateTarget(`donors:${recordId}`)).toBe(false);
    expect(isValidNavigateTarget('programs:workspace:not-a-uuid')).toBe(false);
  });

  it('routes to Settings, which is reachable but is not a NAV_ITEMS entry', () => {
    // Settings never appeared in NAV_ITEMS, so while this catalog derived from
    // NAV_ITEMS it was unreachable, even though the dashboard has always
    // rendered `settings` and `settings:<panel>`.
    expect(NAV_ITEMS.some((item) => item.id === 'settings')).toBe(false);
    expect(isValidNavigateTarget('settings')).toBe(true);
  });

  it('drops config-hidden workspaces that NAV_ITEMS still carries', () => {
    // These are present-but-hidden in NAV_ITEMS. Deriving from the surface
    // registry rather than NAV_ITEMS means hidden-ness is data, so Phil cannot
    // route a user to a window that is not on their screen.
    for (const hidden of ['trail']) {
      expect(NAV_ITEMS.some((item) => item.id === hidden)).toBe(true);
      expect(isValidNavigateTarget(hidden)).toBe(false);
    }
    // Volunteers has no NAV_ITEMS row at all since folding into Team
    // (2026-08-12); it stays an invalid navigate target either way.
    expect(NAV_ITEMS.some((item) => item.id === 'volunteers')).toBe(false);
    expect(isValidNavigateTarget('volunteers')).toBe(false);
  });

  it('routes to Events again now that the tab is back in the nav', () => {
    // Restored 2026-07-28 (founder direction) alongside event pins on the
    // workspace Giving Map. The same `visible` flag that hides a window is what
    // brings it back, on both sides of the runtime split.
    expect(NAV_ITEMS.some((item) => item.id === 'events' && !item.hidden)).toBe(true);
    expect(isValidNavigateTarget('events')).toBe(true);
  });

  it('exposes root keys separately from full targets', () => {
    // `allowedTabs` scoping reasons in roots, so the two sets are not the same.
    expect(LAM_NAVIGATE_MODE_KEYS.has('settings')).toBe(true);
    expect(LAM_NAVIGATE_MODE_KEYS.has('settings:giving')).toBe(false);
    expect(LAM_NAVIGATE_TARGETS.has('settings:giving')).toBe(true);
  });

  it('resolves the root of any target for workspace tab scoping', () => {
    expect(navigateTargetRoot('settings:giving')).toBe('settings');
    expect(navigateTargetRoot('grants')).toBe('grants');
    expect(navigateTargetRoot('  team:directory ')).toBe('team');
    expect(navigateTargetRoot('')).toBe('');
  });
});
