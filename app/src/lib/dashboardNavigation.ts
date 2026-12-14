/**
 * Dashboard tab navigation, as a dispatched event.
 *
 * `DashboardFrame` listens on `DASHBOARD_NAV_EVENT` and calls `setActiveTab`
 * with the resolved target, so any component can move the workspace without a
 * `setDashboardTab` prop drilled down to it.
 *
 * Why this module exists rather than living in `philUiActionBus`, where it was
 * written: the bus is under `features/phil`, so reaching it means importing the
 * Phil barrel, which pulls the structured-grounding readers and a large slice
 * of `@api` behind them. That is a heavy graph for three lines of
 * `dispatchEvent`, and it broke three unrelated finance test files the moment a
 * shared empty-state control needed to navigate.
 *
 * The event name is unchanged (`phil-ui-action`) because DashboardFrame and
 * several feature-level listeners already consume it. `philUiActionBus`
 * re-exports everything here, so there is still exactly one implementation and
 * every existing caller keeps working.
 */

/** The event DashboardFrame listens on. Historical name, dashboard-wide scope. */
export const DASHBOARD_NAV_EVENT = 'phil-ui-action';

/**
 * Minimal gate for client-only tab switches. Declared structurally rather than
 * imported from `philEnvelope` so this module stays free of feature imports.
 */
const DASHBOARD_NAV_GATE = {
  activityKey: 'dashboard_nav',
  availability: 'available',
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
} as const;

/** Switch the nonprofit dashboard to a top-level tab. */
export const dispatchDashboardTabNavigation = (modeKey: string, label = 'Open workspace') => {
  window.dispatchEvent(
    new CustomEvent(DASHBOARD_NAV_EVENT, {
      detail: {
        action: { type: 'navigate_mode', label, modeKey, gate: DASHBOARD_NAV_GATE },
      },
    }),
  );
};

/** Known `settings:*` sub-panels. Matches `SettingsView` panels. */
export type DashboardSettingsPanel =
  | 'integrations'
  | 'profile'
  | 'workspace'
  | 'billing'
  | 'giving'
  | 'support'
  | 'public-profile'
  // Still a valid deep link: SettingsView forwards it to the Report Studio.
  | 'export-reports'
  // The rail item that jumps to the Report Studio on Finance > Reporting.
  | 'reports'
  | 'phil-ai'
  | 'notifications'
  | 'security'
  | 'team-permissions'
  | 'org-profile';

/** Jump to a nonprofit workspace Settings panel. */
export function dispatchDashboardSettingsNavigation(
  panel?: DashboardSettingsPanel | (string & {}) | null,
  label?: string,
) {
  const trimmed = panel != null ? String(panel).trim() : '';
  const modeKey = trimmed.length > 0 ? `settings:${trimmed}` : 'settings';
  dispatchDashboardTabNavigation(
    modeKey,
    label ?? (trimmed.length > 0 ? `Open settings (${trimmed})` : 'Open settings'),
  );
}

/** Spending SoR pills inside ExpenseTab (Wave A ids). */
export type DashboardFinancialsSpendingPill = 'inbox' | 'vendors' | 'overhead' | 'requests';

/**
 * Jump to Finance (and optional Spending pill).
 * Uses `financials:<tab>` or `financials:spending:<pill>` so FinancialsView can
 * open the matching workplace (Wave H).
 */
export function dispatchDashboardFinancialsNavigation(
  section?: string | null,
  spendingPill?: DashboardFinancialsSpendingPill | null,
  label?: string,
) {
  const sec = section != null ? String(section).trim().toLowerCase() : '';
  let modeKey = 'financials';
  if (sec === 'spending' && spendingPill) {
    modeKey = `financials:spending:${spendingPill}`;
  } else if (sec.startsWith('spending:')) {
    modeKey = `financials:${sec}`;
  } else if (sec.length > 0) {
    modeKey = sec.startsWith('financials:') ? sec : `financials:${sec}`;
  }
  const defaultLabel =
    spendingPill != null
      ? `Open Spending › ${spendingPill[0].toUpperCase()}${spendingPill.slice(1)}`
      : sec.length > 0
        ? `Open Finance › ${sec}`
        : 'Open Finance';
  dispatchDashboardTabNavigation(modeKey, label ?? defaultLabel);
}
