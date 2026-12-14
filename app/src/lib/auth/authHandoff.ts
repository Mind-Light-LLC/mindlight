import { DEFAULT_DASHBOARD_TAB, normalizeDashboardTab } from '@lib/dashboardTabs';

const AUTH_HANDOFF_KEY = 'mindlight_auth_handoff';
const ACTIVE_DASHBOARD_TAB_KEY = 'mindlight_active_dashboard_tab';

export interface AuthHandoff {
  destination: string;
  landingTab: string;
  startedAt: number;
}

export function normalizeLandingTab(tab?: string | null): string {
  return normalizeDashboardTab(tab);
}

export function getStoredDashboardTab(): string {
  try {
    return normalizeLandingTab(localStorage.getItem(ACTIVE_DASHBOARD_TAB_KEY));
  } catch {
    return DEFAULT_DASHBOARD_TAB;
  }
}

export function isDashboardRoute(destination?: string | null): boolean {
  if (!destination) return false;

  return (
    destination === '/dashboard' ||
    destination === '/dashboard-v2' ||
    destination.startsWith('/dashboard/') ||
    destination.startsWith('/manage/')
  );
}

export function readAuthHandoff(): AuthHandoff | null {
  try {
    const rawValue = sessionStorage.getItem(AUTH_HANDOFF_KEY);
    if (!rawValue) return null;

    const parsed = JSON.parse(rawValue);
    if (!parsed?.destination) return null;

    return {
      destination: parsed.destination,
      landingTab: normalizeLandingTab(parsed.landingTab),
      startedAt: Number(parsed.startedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeAuthHandoff(
  destination: string,
  landingTab: string = getStoredDashboardTab(),
): AuthHandoff {
  const handoff: AuthHandoff = {
    destination,
    landingTab: normalizeLandingTab(landingTab),
    startedAt: Date.now(),
  };

  try {
    sessionStorage.setItem(AUTH_HANDOFF_KEY, JSON.stringify(handoff));
  } catch {
    /* noop */
  }

  return handoff;
}

export function clearAuthHandoff() {
  try {
    sessionStorage.removeItem(AUTH_HANDOFF_KEY);
  } catch {
    /* noop */
  }
}
