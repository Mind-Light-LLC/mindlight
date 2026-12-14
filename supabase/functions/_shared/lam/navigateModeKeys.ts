/**
 * Dashboard targets Phil may navigate to (Edge mirror).
 *
 * DERIVED since 2026-07-28 (Planning Agent program, Track A5) from
 * `_shared/platform/surfaceRegistry.ts`. This was a hand-mirrored literal, and
 * a three-way drift had opened against the client catalog it was meant to
 * mirror (`src/features/phil/lam/catalog/targets/navigation.ts`, which derives
 * from `NAV_ITEMS`):
 *
 *   - `marketing` was offered here and REJECTED by the client, so a staged
 *     navigation to it was silently dropped by the executor.
 *   - `verification` and `trail` were accepted by the client and never offered
 *     here, so Phil could not send anyone to the Verification workspace.
 *
 * Both catalogs now project from the same registry, so they cannot disagree.
 * `trail` stays out because it is hidden and aliases to `home`; `impact` stays
 * out because it is pre-launch and Phil must not route anyone into a surface
 * with no data behind it.
 *
 * SUB-TAB TARGETS. The workspace is not URL-routed, and deep links use the
 * dashboard's own `<tab>:<subTab>` string (`settings:giving`,
 * `financials:spending`). `DashboardViewManager` has always understood that
 * form and `dispatchDashboardSettingsNavigation` has always built it; the only
 * thing stopping Phil from using it was that this catalog held bare mode keys.
 * It now accepts any surface the registry marks visible and navigable, so
 * "where do I change our payout account" can end at Settings, Giving rather
 * than at Settings.
 */

import { listNavigableSurfaces } from '../platform/surfaceRegistry.ts';

/**
 * Every navigable target, bare mode keys and `<tab>:<subTab>` alike.
 * Visible-and-navigable only, so a hidden surface can never be a target.
 */
export const LAM_NAVIGATE_TARGETS: ReadonlySet<string> = new Set(
  listNavigableSurfaces().map((entry) => entry.id),
);

/**
 * The root mode keys. Kept as a named export because callers that scope by tab
 * (workspace `allowedTabs`, telemetry) reason in roots, not full targets.
 */
export const LAM_NAVIGATE_MODE_KEYS: ReadonlySet<string> = new Set(
  listNavigableSurfaces()
    .filter((entry) => entry.subTab === null)
    .map((entry) => entry.tab),
);

/** True for a target the client executor will accept. Pure; never throws. */
export function isValidNavigateTarget(target: string): boolean {
  if (typeof target !== 'string') return false;
  return LAM_NAVIGATE_TARGETS.has(target.trim());
}

/** The root tab of a target, for workspace tab scoping. '' when malformed. */
export function navigateTargetRoot(target: string): string {
  if (typeof target !== 'string') return '';
  return target.trim().split(':')[0] ?? '';
}
