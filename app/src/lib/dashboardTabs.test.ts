import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_TAB_PARAM,
  DEFAULT_DASHBOARD_TAB,
  getDashboardTabKey,
  isDefaultDashboardTab,
  normalizeDashboardTab,
  readDashboardTabParam,
  shouldMirrorDashboardTab,
} from './dashboardTabs';

describe('the dashboard URL address (DR-010, D1.5b)', () => {
  it('is one param, named tab', () => {
    expect(DASHBOARD_TAB_PARAM).toBe('tab');
  });

  it('reads the address out of a search string or params, trimmed, null when absent', () => {
    expect(readDashboardTabParam('?tab=donors:segments')).toBe('donors:segments');
    expect(readDashboardTabParam(new URLSearchParams('tab= verification '))).toBe('verification');
    expect(readDashboardTabParam('?tab=')).toBeNull();
    expect(readDashboardTabParam('?other=1')).toBeNull();
    expect(readDashboardTabParam(null)).toBeNull();
    expect(readDashboardTabParam(undefined)).toBeNull();
  });

  describe('shouldMirrorDashboardTab', () => {
    it('writes when the root workspace changed', () => {
      expect(shouldMirrorDashboardTab('donors:directory', 'team')).toBe(true);
      expect(shouldMirrorDashboardTab(null, 'donors')).toBe(true);
    });

    it('writes a sub-addressed tab under the same root (a Phil navigate)', () => {
      expect(shouldMirrorDashboardTab('donors:today', 'donors:segments')).toBe(true);
      expect(shouldMirrorDashboardTab('donors', 'donors:segments')).toBe(true);
    });

    it('leaves a user-chosen sub-tab alone when the shell only knows the bare root', () => {
      // The nav hook wrote `donors:today`; the shell's activeTab is still
      // `donors`. Writing the root back would erase the choice.
      expect(shouldMirrorDashboardTab('donors:today', 'donors')).toBe(false);
    });

    it('is a no-op when the URL already carries the address, or the tab is empty', () => {
      expect(shouldMirrorDashboardTab('team:directory', 'team:directory')).toBe(false);
      expect(shouldMirrorDashboardTab(null, 'phil')).toBe(false);
      expect(shouldMirrorDashboardTab('home', '')).toBe(false);
    });
  });
});

describe('dashboardTabs (Phil is the signed-in home)', () => {
  it('defaults to phil', () => {
    expect(DEFAULT_DASHBOARD_TAB).toBe('phil');
    expect(normalizeDashboardTab(null)).toBe('phil');
    expect(normalizeDashboardTab('')).toBe('phil');
    expect(normalizeDashboardTab('   ')).toBe('phil');
  });

  it('leaves an explicit home address on Home, not on the default', () => {
    // Home moved into the rail's More group; a bookmark to it still opens it.
    expect(normalizeDashboardTab('home')).toBe('home');
    expect(normalizeDashboardTab('phil')).toBe('phil');
  });

  it('keeps the legacy team:structure alias', () => {
    expect(normalizeDashboardTab('team:structure')).toBe('team');
  });

  it('lands the old Team chat sub-tab addresses on the Team Chat workspace', () => {
    // Team chat left the Team tab on 2026-10-31 and is its own workspace since
    // 2026-11-16. Bookmarks and Phil's `team:chat` navigate target follow it.
    expect(normalizeDashboardTab('team:chat')).toBe('team-chat');
    expect(normalizeDashboardTab('team:conversations')).toBe('team-chat');
    expect(getDashboardTabKey('team:chat')).toBe('team-chat');
    expect(normalizeDashboardTab('team-chat')).toBe('team-chat');
    // Every other Team address stays on Team.
    expect(normalizeDashboardTab('team:directory')).toBe('team:directory');
    expect(normalizeDashboardTab('team')).toBe('team');
  });

  it('forwards retired chats and chats:* addresses to home:phil (D-2026-12-09b)', () => {
    expect(normalizeDashboardTab('chats')).toBe('home:phil');
    expect(normalizeDashboardTab('chats:agents')).toBe('home:phil');
    expect(normalizeDashboardTab('chats:conversations')).toBe('home:phil');
    expect(normalizeDashboardTab('chats:inbox')).toBe('home:phil');
    expect(getDashboardTabKey('chats:agents')).toBe('home');
  });

  it('leaves scoped and regular ids untouched', () => {
    expect(normalizeDashboardTab('settings:profile')).toBe('settings:profile');
    expect(normalizeDashboardTab('grants')).toBe('grants');
    expect(normalizeDashboardTab('donors')).toBe('donors');
    expect(normalizeDashboardTab('program-workspace:abc')).toBe('program-workspace:abc');
  });

  it('treats phil, and an empty address, as the default tab', () => {
    expect(isDefaultDashboardTab('phil')).toBe(true);
    expect(isDefaultDashboardTab(null)).toBe(true);
    // The legacy ids alias to Home, which is no longer the default.
    expect(isDefaultDashboardTab('overview')).toBe(false);
    expect(isDefaultDashboardTab('home')).toBe(false);
    expect(isDefaultDashboardTab('grants')).toBe(false);
  });

  it('derives the root key through normalization', () => {
    expect(getDashboardTabKey('team:structure')).toBe('team');
    expect(getDashboardTabKey('settings:profile')).toBe('settings');
  });
});
