/**
 * Bridges Financial Management sub-tab state into Phil's request `sourceContext`.
 * Session-only — cleared when the user leaves the financials dashboard tab.
 */
const SUBTAB_KEY = 'mindlight_financials_phil_subtab';

export function persistFinancialsPhilSubTab(subTab: string | null | undefined): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (!subTab) {
      sessionStorage.removeItem(SUBTAB_KEY);
      return;
    }
    sessionStorage.setItem(SUBTAB_KEY, subTab);
  } catch {
    /* quota / private mode */
  }
}

export function readFinancialsPhilSubTab(): string | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const v = sessionStorage.getItem(SUBTAB_KEY);
    return v && v.length > 0 ? v : null;
  } catch {
    return null;
  }
}

export function clearFinancialsPhilSubTab(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(SUBTAB_KEY);
  } catch {
    /* ignore */
  }
}
