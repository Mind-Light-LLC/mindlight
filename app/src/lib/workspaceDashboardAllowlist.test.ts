import { describe, expect, it } from 'vitest';
import {
  getAssignableDashboardTabs,
  mergeImplicitDashboardTabs,
  normalizeStaffDashboardAllowlist,
  isDashboardTabAllowed,
} from './workspaceDashboardAllowlist';

describe('workspaceDashboardAllowlist', () => {
  it('merges implicit settings and home', () => {
    expect(mergeImplicitDashboardTabs(['phil'])).toEqual(
      expect.arrayContaining(['phil', 'settings', 'home']),
    );
  });

  it('normalizes empty staff allowlist to phil + implicit', () => {
    const result = normalizeStaffDashboardAllowlist([]);
    expect(result).toContain('phil');
    expect(result).toContain('settings');
    expect(result).toContain('home');
  });

  it('expands explicit picks with implicit tabs', () => {
    expect(normalizeStaffDashboardAllowlist(['grants'])).toEqual(
      expect.arrayContaining(['grants', 'settings', 'home']),
    );
  });

  it('allows settings sub-routes when settings is implicit', () => {
    expect(isDashboardTabAllowed('settings:profile', mergeImplicitDashboardTabs(['phil']))).toBe(
      true,
    );
  });

  it('keeps donors and events admin-assignable; volunteers folded into team (2026-08-12)', () => {
    const ids = getAssignableDashboardTabs().map((tab) => tab.id);
    expect(ids).toContain('donors');
    // Events unhidden for launch (2026-07-12 honesty sweep): assignable like any visible tab.
    expect(ids).toContain('events');
    // Volunteers is reachable through the team grant now; no separate assignable unit.
    expect(ids).not.toContain('volunteers');
  });

  it('drops hidden or skipped tabs from the assignable list', () => {
    const ids = getAssignableDashboardTabs().map((tab) => tab.id);
    expect(ids).not.toContain('impact');
    expect(ids).not.toContain('marketing');
    expect(ids).not.toContain('platform-admin');
    expect(ids).not.toContain('client-portal');
  });
});
