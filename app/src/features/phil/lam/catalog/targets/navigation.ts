import { PHIL_NAVIGABLE_SURFACES } from '../../../runtime/philManifest.generated';
import { LAM_OPEN_MODAL_TARGETS } from './modals';

/**
 * `navigate` targets Phil can route a user to.
 *
 * DERIVED since 2026-07-28 (Planning Agent program, Track A5) from the platform
 * surface registry, via `npm run phil:manifest`. This used to derive from
 * `NAV_ITEMS` while the Edge side (`_shared/lam/navigateModeKeys.ts`) held a
 * hand-mirrored literal, and the two had drifted apart three ways: Edge offered
 * `marketing`, which this catalog rejected, so the executor silently dropped
 * any staged navigation to it; this catalog accepted `verification` and
 * `trail`, which Edge never offered, so Phil could not send anyone to the
 * Verification workspace. Both sides now project from the same registry.
 *
 * Targets include `<tab>:<section>` addresses (`settings:giving`), which is the
 * dashboard's own deep-link form: `DashboardViewManager` and
 * `dispatchDashboardSettingsNavigation` have always understood it.
 *
 * Surfaces the user cannot see are absent, so Phil can never route someone to a
 * window that is not on their screen. To restore one, flip it in the registry
 * and regenerate; never hand-edit the generated list.
 *
 * Two different flags produce that absence, and they are not interchangeable:
 *   - `visible: false`  the surface is config-hidden outright (`volunteers`,
 *                       `impact`, `marketing`, `platform-admin`).
 *   - `navigable: false` the surface is still READ and still describable, it is
 *                       just not a destination (`verification`, `campaigns`,
 *                       and `home`, which is where the cards are read FROM).
 *
 * Corrected 2026-08-18. This paragraph listed `events` and `trail` as absent
 * for being `visible: false`. `events` was restored to the nav on 2026-07-28
 * and has been a live navigable target ever since, sitting in the generated
 * list this very module imports; `trail` is absent because it folded into Home,
 * not because it is hidden. The comment was describing the config of a
 * different day and nothing checks a comment, so it simply kept being read as
 * true. State the RULE here and let the generated list carry the membership.
 */
export const LAM_NAVIGATE_TARGETS: ReadonlySet<string> = new Set(PHIL_NAVIGABLE_SURFACES);

/**
 * The root mode keys only. Callers that scope by tab (workspace `allowedTabs`)
 * reason in roots, not in full targets.
 */
export const LAM_NAVIGATE_MODE_KEYS: ReadonlySet<string> = new Set(
  PHIL_NAVIGABLE_SURFACES.map((target) => target.split(':')[0]),
);

/** The root tab of a target, for workspace tab scoping. '' when malformed. */
export function navigateTargetRoot(target: string): string {
  if (typeof target !== 'string') return '';
  return target.trim().split(':')[0] ?? '';
}

const RECORD_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * True when `target` is one of the two openable record deep-link addresses
 * produced by `open_record` (`grants:<uuid>` or `programs:workspace:<uuid>`),
 * gated by whether its parent root surface is currently navigable.
 */
export function isOpenableRecordNavigateTarget(target: string): boolean {
  if (typeof target !== 'string') return false;
  const trimmed = target.trim();
  if (trimmed.startsWith('grants:')) {
    const recordId = trimmed.slice('grants:'.length);
    return LAM_NAVIGATE_MODE_KEYS.has('grants') && RECORD_UUID_RE.test(recordId);
  }
  if (trimmed.startsWith('programs:workspace:')) {
    const recordId = trimmed.slice('programs:workspace:'.length);
    return LAM_NAVIGATE_MODE_KEYS.has('programs') && RECORD_UUID_RE.test(recordId);
  }
  return false;
}

export function isValidNavigateTarget(target: string): boolean {
  if (typeof target !== 'string') return false;
  const trimmed = target.trim();
  return LAM_NAVIGATE_TARGETS.has(trimmed) || isOpenableRecordNavigateTarget(trimmed);
}

export function isValidOpenModalTarget(target: string): boolean {
  return LAM_OPEN_MODAL_TARGETS.has(target.trim());
}
