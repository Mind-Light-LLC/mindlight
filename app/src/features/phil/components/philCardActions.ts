/**
 * Split a v3 card's `actions` into the four affordances one card shell can offer:
 * open, edit, approve, watch.
 *
 * A card has always been able to carry `navigate` steps, and the renderer used
 * to fold them into a single "Apply" button, which is the wrong verb for them:
 * applying is a commitment, opening a window is not. The same is true of a draft
 * edit versus an approval: one changes a form, the other commits. This split
 * gives each kind its own control so the footer never lies about what a press
 * will do.
 *
 * Watch is a reserved slot. Nothing in the LAM catalog is a watch step yet, so
 * the pile stays empty until a real watch action exists. Rendering a Watch
 * button that does nothing would be the same failure this surface exists to end.
 *
 * Pure, no React, no I/O: the renderer stays presentational and this stays
 * testable on its own.
 *
 * THE DROP RULE. A navigate step whose target is not in the closed catalog is
 * dropped here rather than passed through to another pile. The client executor
 * would refuse it anyway (`runTaskActionsLive` re-validates against the catalog
 * and the workspace `allowedTabs`), so passing it through would render a control
 * whose press does nothing. A card with an unreachable target renders as a plain
 * card, which is honest.
 *
 * No `any`. No em dashes.
 */

import { isValidNavigateTarget, navigateTargetRoot } from '../lam/catalog/targets/navigation';
import type { TaskActionV1 } from '../lam';

/** One "Open X" control derived from a validated `navigate` step. */
export interface CardNavAffordance {
  /** Stable React key. */
  key: string;
  /** Button copy, e.g. "Open Spending › Inbox". */
  label: string;
  /** The validated navigate target, e.g. `financials:spending:inbox`. */
  target: string;
  /** The root tab, for accent resolution. */
  root: string;
  /** The original step, handed back to the governed runner unchanged. */
  action: TaskActionV1;
}

export interface SplitCardActions {
  /** Validated, deduped navigate steps, in card order. Open. */
  navigations: CardNavAffordance[];
  /**
   * Every non-navigate step, in card order. Kept so existing callers that treat
   * the footer as one Apply pile still compile; the renderer uses the four
   * named piles below.
   */
  applyActions: TaskActionV1[];
  /** Governed commits (`commits_on_approve`). Approve. */
  approveActions: TaskActionV1[];
  /** Draft / form edits (`draft`, `form_patch`, `open_modal`). Edit. */
  editActions: TaskActionV1[];
  /** Reserved. Empty until a real watch action exists. Watch. */
  watchActions: TaskActionV1[];
}

/**
 * A card offers at most this many doors. More than three reads as a toolbar, and
 * a card that wants a toolbar wanted to be a surface block.
 */
export const MAX_CARD_NAV_AFFORDANCES = 3;

/** Bound on button copy, so one long intent cannot blow out the card footer. */
const LABEL_MAX = 48;

const EMPTY_SPLIT: SplitCardActions = {
  navigations: [],
  applyActions: [],
  approveActions: [],
  editActions: [],
  watchActions: [],
};

function trimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Button copy, in descending order of how deliberately it was authored:
 * `args.label` (what the producer wrote for this control), then `intent` (what
 * the producer told the runtime it was doing), then a derived fallback so a
 * minimal step still renders something a person can read.
 */
function readNavLabel(action: TaskActionV1, target: string): string {
  const args = action.args as Record<string, unknown> | undefined;
  const label = trimmedString(args?.label) ?? trimmedString(action.intent) ?? `Open ${target}`;
  return label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1).trimEnd()}…` : label;
}

/** True when the step is a navigate step this client can actually honor. */
function isRenderableNavigate(action: TaskActionV1): boolean {
  if (!action || action.actionKind !== 'navigate') return false;
  return typeof action.target === 'string' && isValidNavigateTarget(action.target);
}

/**
 * Which named pile a non-navigate step belongs on. Watch has no producer yet, so
 * nothing maps here; an unknown step falls through to Approve rather than
 * vanishing.
 */
export function cardShellKind(action: TaskActionV1): 'approve' | 'edit' | 'watch' {
  if (action.risk === 'commits_on_approve') return 'approve';
  if (
    action.actionKind === 'form_patch' ||
    action.actionKind === 'open_modal' ||
    action.risk === 'draft'
  ) {
    return 'edit';
  }
  return 'approve';
}

/**
 * Partition a card's actions. Tolerant of a malformed list (a card arrives over
 * the wire), and never throws: anything unrecognizable is simply not offered.
 */
export function splitCardActions(
  actions: readonly TaskActionV1[] | null | undefined,
): SplitCardActions {
  if (!Array.isArray(actions) || actions.length === 0) {
    return EMPTY_SPLIT;
  }

  const navigations: CardNavAffordance[] = [];
  const approveActions: TaskActionV1[] = [];
  const editActions: TaskActionV1[] = [];
  const watchActions: TaskActionV1[] = [];
  const seenTargets = new Set<string>();

  for (const action of actions) {
    if (!action || typeof action !== 'object') continue;

    if (action.actionKind === 'navigate') {
      // An invalid target is dropped, not demoted. See THE DROP RULE.
      if (!isRenderableNavigate(action)) continue;
      const target = action.target.trim();
      if (seenTargets.has(target)) continue;
      if (navigations.length >= MAX_CARD_NAV_AFFORDANCES) continue;
      seenTargets.add(target);
      navigations.push({
        key: `${target}:${action.stepIndex}`,
        label: readNavLabel(action, target),
        target,
        root: navigateTargetRoot(target),
        action,
      });
      continue;
    }

    const kind = cardShellKind(action);
    if (kind === 'edit') editActions.push(action);
    else if (kind === 'watch') watchActions.push(action);
    else approveActions.push(action);
  }

  return {
    navigations,
    applyActions: [...editActions, ...approveActions, ...watchActions],
    approveActions,
    editActions,
    watchActions,
  };
}
