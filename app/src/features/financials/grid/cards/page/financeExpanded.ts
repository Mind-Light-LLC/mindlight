/**
 * Shared helpers for the Finance cards' expanded stencils (page, money and funds). Each
 * card's model hook reads `useFinanceCardData` and builds one of the seven expanded models;
 * these helpers keep the money slots, the read states and the door actions the same on
 * every card. Nothing here writes: a door only opens another card or dashboard tab.
 */
import { compactSlotMoney } from '@features/widgets';
import type { ExpandedAction, ExpandedModelBase, ExpandedStencilContext } from '@features/widgets';
import {
  dispatchDashboardSettingsNavigation,
  dispatchDashboardTabNavigation,
} from '@lib/dashboardNavigation';
import type { FaceState, FinanceCardData } from '../../financeCardData';
import {
  buildFinanceAskPhilPayload,
  launchFinanceSidePortalArtifact,
} from '../../workbench/financeSidePortalBridge';

const OPEN_CONNECT_TOOLS_MODAL_EVENT = 'ml-open-connect-tools-modal';

/** A money figure for a pill, chip or chart label: `$148.4K`. */
export const pillUsd = (amount: number): string => compactSlotMoney(amount, 'pill');

/** A money figure for a header or callout: `$148,400`. */
export const headerUsd = (amount: number): string => compactSlotMoney(amount, 'header');

/** The surface's loading and error lines from a face's state. */
export function faceRead(
  state: FaceState,
  errorLine: string,
): Pick<ExpandedModelBase, 'loading' | 'error'> {
  if (state === 'loading') return { loading: true };
  if (state === 'error') return { error: errorLine };
  return {};
}

/** A quiet door to another card or tab. Opening is never a governed write. */
export function doorAction(id: string, label: string): ExpandedAction {
  return { id, label, tone: 'outline' };
}

/**
 * Where a door goes:
 * - `card:<key>` opens that Finance card in place of this one
 * - `tab:<tab>` opens another dashboard tab (falling back to dashboard navigation)
 * - `settings:<panel>` opens a workspace settings panel (e.g. `settings:integrations`)
 * - `connect:tools` opens the Connect Your Tools modal (Plaid, QuickBooks, Stripe, Ramp)
 * - `brief:<key>` launches a grounded Finance brief in the Side Portal
 */
export function openDoor(
  doorId: string,
  ctx: Pick<ExpandedStencilContext, 'open'> &
    Partial<Pick<ExpandedStencilContext, 'card' | 'collapse'>>,
  data: Pick<FinanceCardData, 'openDashboardTab'> & Partial<FinanceCardData>,
): void {
  if (doorId.startsWith('card:')) {
    ctx.open(doorId.slice('card:'.length));
    return;
  }
  if (doorId.startsWith('tab:')) {
    const tab = doorId.slice('tab:'.length);
    if (data.openDashboardTab) {
      data.openDashboardTab(tab);
    } else if (typeof window !== 'undefined') {
      dispatchDashboardTabNavigation(tab);
    }
    return;
  }
  if (doorId.startsWith('settings:')) {
    if (typeof window !== 'undefined') {
      dispatchDashboardSettingsNavigation(doorId.slice('settings:'.length));
    }
    return;
  }
  if (doorId === 'connect:tools') {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(OPEN_CONNECT_TOOLS_MODAL_EVENT, {
          detail: { source: `finances-card:${ctx.card?.key ?? 'finances'}` },
        }),
      );
    }
    return;
  }
  if (doorId.startsWith('brief:')) {
    const key = doorId.slice('brief:'.length);
    const card = ctx.card ?? { key, title: key };
    const payload = buildFinanceAskPhilPayload({ card }, data as FinanceCardData);
    launchFinanceSidePortalArtifact(payload, ctx.collapse);
  }
}

/** `1 fund`, `3 funds`. */
export const countOf = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;
