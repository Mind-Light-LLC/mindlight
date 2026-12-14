import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAuthHandoff,
  getStoredDashboardTab,
  isDashboardRoute,
  readAuthHandoff,
  writeAuthHandoff,
} from './authHandoff';

describe('authHandoff helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('writes and reads auth handoff using the saved dashboard tab', () => {
    localStorage.setItem('mindlight_active_dashboard_tab', 'campaigns');

    const handoff = writeAuthHandoff('/manage/np-1');

    expect(handoff.destination).toBe('/manage/np-1');
    expect(handoff.landingTab).toBe('campaigns');
    expect(readAuthHandoff()).toMatchObject({
      destination: '/manage/np-1',
      landingTab: 'campaigns',
    });
  });

  it('defaults the landing tab to phil when nothing valid is stored', () => {
    expect(getStoredDashboardTab()).toBe('phil');

    writeAuthHandoff('/dashboard-v2', '');

    expect(readAuthHandoff()).toMatchObject({
      destination: '/dashboard-v2',
      landingTab: 'phil',
    });
  });

  it('clears auth handoff state', () => {
    writeAuthHandoff('/dashboard');
    clearAuthHandoff();

    expect(readAuthHandoff()).toBeNull();
  });

  it('identifies dashboard-bound routes', () => {
    expect(isDashboardRoute('/dashboard')).toBe(true);
    expect(isDashboardRoute('/dashboard/np-123')).toBe(true);
    expect(isDashboardRoute('/manage/np-123')).toBe(true);
    expect(isDashboardRoute('/dashboard-v2')).toBe(true);
    expect(isDashboardRoute('/login')).toBe(false);
    expect(isDashboardRoute('/map')).toBe(false);
    expect(isDashboardRoute(null)).toBe(false);
  });
});
