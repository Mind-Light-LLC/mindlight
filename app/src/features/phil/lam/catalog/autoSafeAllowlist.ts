import { LAM_OPEN_MODAL_TARGETS } from './targets/modals';
import type { TaskActionV1 } from '../schema/taskActionTypes';

/**
 * Steps that may run without an explicit human confirmation in v1 LAM.
 * Tighten/expand per `docs/engineering/PHIL_LAM_CONTRACT.md` §5.
 * Covers read-only `navigate` + `fetch_context`, plus allowlisted `open_modal`
 * UI launchers (`LAM_OPEN_MODAL_TARGETS`) which open forms without mutating rows.
 */
export function isAutoSafeTaskAction(action: TaskActionV1): boolean {
  if (action.actionKind === 'open_modal') {
    return (
      (action.risk === 'read_only' || action.risk === 'draft') &&
      LAM_OPEN_MODAL_TARGETS.has(action.target.trim())
    );
  }
  if (action.risk !== 'read_only') return false;
  return action.actionKind === 'navigate' || action.actionKind === 'fetch_context';
}

/**
 * Steps that run with NO client flag set, because the tool contract already
 * promised the user they would happen.
 *
 * `navigate_user`'s tool description requires Phil to announce the destination
 * ("tell the user where you are taking them and what they will find there"), so
 * the model is compelled to promise motion. Gating execution behind
 * `VITE_PHIL_LAM_EXECUTE` meant that with the flag unset, which is the default
 * everywhere including production, Phil said "Taking you to Finance, Overview"
 * and nothing moved. The flag was defending a write surface; navigation was
 * never one, and it got caught in the blast radius.
 *
 * Safe to ungate because every real check still runs downstream in
 * `runTaskActionsLive`: `validateTaskActionBatch` against the closed navigate
 * catalog, the risk policy (`expectedRiskForTaskAction` + `riskIsAcceptable`),
 * and `deps.canNavigate` against the workspace's `allowedTabs`. A stale or
 * forged target is still blocked. It no longer needs a flag to be checked.
 *
 * Deliberately NARROWER than {@link isAutoSafeTaskAction}: `fetch_context` is
 * auto-safe but stays flagged, because nothing in its contract promised the
 * user anything, so ungating it would widen the surface without a reason.
 */
export function isAlwaysExecutableTaskAction(action: TaskActionV1): boolean {
  return action.risk === 'read_only' && action.actionKind === 'navigate';
}

/**
 * Does this raw staged batch still contain anything the execute flag gates?
 *
 * Reads the UNVALIDATED envelope shape on purpose: the caller is the DEV-only
 * "set VITE_PHIL_LAM_EXECUTE=1" hint, which renders before any batch validation
 * and must not claim steps are stranded when the only step is a navigation that
 * now runs on its own. Anything it cannot read as a plain navigate counts as
 * gated, so the hint errs toward being shown rather than silently wrong.
 */
export function rawTaskActionsNeedExecuteFlag(raw: unknown[]): boolean {
  return raw.some((entry) => {
    if (typeof entry !== 'object' || entry === null) return true;
    const { actionKind, risk } = entry as { actionKind?: unknown; risk?: unknown };
    return !(actionKind === 'navigate' && risk === 'read_only');
  });
}
