/**
 * Cross-workspace entity spine and return-navigation stack for canonical card pop-ups.
 * Lets an operator click a connected workspace pill (for example, Programs -> Grants Awards
 * or Grants -> Finances Restricted Funds), switches the active dashboard workspace tab,
 * opens the target card pre-filtered to that entity, and preserves a one-click Back stack.
 */
import { isTestNonprofit } from '@data/dev_test_nonprofit';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import type { CardPopupFilter } from './cardCapture';
import { writeCardParam } from './cardSearchParam';
import { canOpenCard, type CardViewer } from './cardVisibility';
import type { CardDefinition, CardPage } from './gridTypes';
import { dispatchPhilCardCommand } from './usePhilCardCommands';

export const CROSS_WORKSPACE_HOP_STORAGE_KEY = 'ml_cross_ws_card_hop_v1';
export const CROSS_WORKSPACE_ARRIVAL_STORAGE_KEY = 'ml_cross_ws_card_arrival_v1';
export const CROSS_WORKSPACE_HOP_EVENT = 'ml-cross-ws-card-hop';

export interface PendingWorkspaceCardArrival {
  readonly page: CardPage;
  readonly cardKey: string;
  readonly filter?: CardPopupFilter;
}

const MAX_HOP_DEPTH = 8;

export interface CrossWorkspaceCardLink {
  readonly id: string;
  readonly targetPage: CardPage;
  readonly targetCardKey: string;
  readonly workspaceLabel: string;
  readonly detail: string;
  readonly filter?: CardPopupFilter;
}

export interface CrossWorkspaceHopEntry {
  readonly fromPage: CardPage;
  readonly fromCardKey: string;
  readonly fromCardTitle: string;
  readonly fromWorkspaceLabel: string;
  readonly targetPage: CardPage;
  readonly targetCardKey: string;
  readonly filter?: CardPopupFilter;
  readonly hoppedAt: string;
}

export type WorkspaceTabNavigator = (
  dashboardTab: string,
  targetPage: CardPage,
  targetCardKey: string,
  filter?: CardPopupFilter,
) => void;

const PAGE_TO_DASHBOARD_TAB: Record<CardPage, string> = {
  home: 'home',
  finances: 'financials',
  grants: 'grants',
  donors: 'donors',
  programs: 'programs',
  events: 'events',
  campaigns: 'campaigns',
  cases: 'programs',
  team: 'team',
  'team-chat': 'team',
  verification: 'verification',
  auditing: 'grants',
};

const PAGE_LABELS: Record<CardPage, string> = {
  home: 'Home',
  finances: 'Finances',
  grants: 'Grants',
  donors: 'Donors',
  programs: 'Programs',
  events: 'Events',
  campaigns: 'Campaigns',
  cases: 'Programs',
  team: 'Team',
  'team-chat': 'Team Chat',
  verification: 'Compliance',
  auditing: 'Grants',
};

export function workspaceLabelForPage(page: CardPage): string {
  return PAGE_LABELS[page] ?? 'Workspace';
}

export function dashboardTabForCardPage(page: CardPage): string {
  return PAGE_TO_DASHBOARD_TAB[page] ?? page;
}

/**
 * Deploy-is-not-release gate (D-2026-10-06a): turns on automatically for
 * `mind-light-test-nonprofit` (including scoped custom workspace keys) and
 * fixture preview surfaces while staying dark on customer organizations.
 */
export function isCanonicalCardWorkbenchEnabled(
  orgKey?: string | null,
  explicit?: boolean,
): boolean {
  if (typeof explicit === 'boolean') return explicit;
  if (typeof orgKey !== 'string' || !orgKey.trim()) return false;
  const baseOrg = orgKey.split(':')[0]?.trim() ?? '';
  return isTestNonprofit(baseOrg) || baseOrg === 'preview' || baseOrg === 'preview-pack';
}

function readHopStack(): CrossWorkspaceHopEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(CROSS_WORKSPACE_HOP_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is CrossWorkspaceHopEntry =>
      Boolean(
        item &&
        typeof item === 'object' &&
        typeof (item as CrossWorkspaceHopEntry).fromPage === 'string' &&
        typeof (item as CrossWorkspaceHopEntry).fromCardKey === 'string' &&
        typeof (item as CrossWorkspaceHopEntry).targetPage === 'string' &&
        typeof (item as CrossWorkspaceHopEntry).targetCardKey === 'string',
      ),
    );
  } catch {
    return [];
  }
}

function writeHopStack(entries: readonly CrossWorkspaceHopEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (entries.length === 0) {
      window.sessionStorage.removeItem(CROSS_WORKSPACE_HOP_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(
        CROSS_WORKSPACE_HOP_STORAGE_KEY,
        JSON.stringify(entries.slice(-MAX_HOP_DEPTH)),
      );
    }
    window.dispatchEvent(new CustomEvent(CROSS_WORKSPACE_HOP_EVENT));
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearCrossWorkspaceHops(): void {
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(CROSS_WORKSPACE_ARRIVAL_STORAGE_KEY);
    } catch {
      /* ignore storage errors */
    }
  }
  writeHopStack([]);
}

function writePendingArrival(arrival: PendingWorkspaceCardArrival | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!arrival) {
      window.sessionStorage.removeItem(CROSS_WORKSPACE_ARRIVAL_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(CROSS_WORKSPACE_ARRIVAL_STORAGE_KEY, JSON.stringify(arrival));
    }
  } catch {
    /* ignore storage errors */
  }
}

export function consumePendingWorkspaceArrival(page: CardPage): PendingWorkspaceCardArrival | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(CROSS_WORKSPACE_ARRIVAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed as PendingWorkspaceCardArrival).page !== page ||
      typeof (parsed as PendingWorkspaceCardArrival).cardKey !== 'string'
    ) {
      return null;
    }
    window.sessionStorage.removeItem(CROSS_WORKSPACE_ARRIVAL_STORAGE_KEY);
    return parsed as PendingWorkspaceCardArrival;
  } catch {
    return null;
  }
}

export function peekCrossWorkspaceHopForTarget(
  page: CardPage,
  cardKey: string,
): CrossWorkspaceHopEntry | null {
  const stack = readHopStack();
  const top = stack[stack.length - 1];
  if (!top) return null;
  return top.targetPage === page && top.targetCardKey === cardKey ? top : null;
}

function syncLocationForCardHop(dashboardTab: string, cardKey: string): void {
  if (typeof window === 'undefined') return;
  const withCard = new URLSearchParams(writeCardParam(window.location.search, cardKey));
  withCard.set(DASHBOARD_TAB_PARAM, dashboardTab);
  const nextUrl = `${window.location.pathname}?${withCard.toString()}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl);
}

export function navigateToConnectedWorkspaceCard(args: {
  readonly link: CrossWorkspaceCardLink;
  readonly fromCard: Pick<CardDefinition, 'page' | 'key' | 'title'>;
  readonly customNavigator?: WorkspaceTabNavigator;
}): void {
  const { link, fromCard, customNavigator } = args;
  const stack = readHopStack();
  const entry: CrossWorkspaceHopEntry = {
    fromPage: fromCard.page,
    fromCardKey: fromCard.key,
    fromCardTitle: fromCard.title,
    fromWorkspaceLabel: workspaceLabelForPage(fromCard.page),
    targetPage: link.targetPage,
    targetCardKey: link.targetCardKey,
    filter: link.filter,
    hoppedAt: new Date().toISOString(),
  };
  writeHopStack([...stack, entry]);

  const dashboardTab = dashboardTabForCardPage(link.targetPage);
  if (customNavigator) {
    customNavigator(dashboardTab, link.targetPage, link.targetCardKey, link.filter);
    return;
  }
  writePendingArrival({
    page: link.targetPage,
    cardKey: link.targetCardKey,
    filter: link.filter,
  });
  syncLocationForCardHop(dashboardTab, link.targetCardKey);
  dispatchDashboardTabNavigation(dashboardTab, `Open ${link.workspaceLabel}`);
  dispatchPhilCardCommand({
    action: 'open',
    page: link.targetPage,
    cardKey: link.targetCardKey,
    period: link.filter?.period,
    category: link.filter?.category,
  });
}

export function returnFromCrossWorkspaceHop(
  customNavigator?: WorkspaceTabNavigator,
): CrossWorkspaceHopEntry | null {
  const stack = readHopStack();
  const popped = stack.pop() ?? null;
  writeHopStack(stack);
  if (!popped) return null;

  const dashboardTab = dashboardTabForCardPage(popped.fromPage);
  if (customNavigator) {
    customNavigator(dashboardTab, popped.fromPage, popped.fromCardKey);
    return popped;
  }
  writePendingArrival({
    page: popped.fromPage,
    cardKey: popped.fromCardKey,
  });
  syncLocationForCardHop(dashboardTab, popped.fromCardKey);
  dispatchDashboardTabNavigation(dashboardTab, `Back to ${popped.fromWorkspaceLabel}`);
  dispatchPhilCardCommand({
    action: 'open',
    page: popped.fromPage,
    cardKey: popped.fromCardKey,
  });
  return popped;
}

/**
 * Role-aware fallback cross-workspace graph when a page has not provided live dynamic counts.
 */
export function defaultConnectedWorkspaceLinks(
  card: CardDefinition,
  viewer?: CardViewer,
): readonly CrossWorkspaceCardLink[] {
  if (viewer && !canOpenCard(card, viewer)) return [];
  const canSeeDonorDetail = !viewer || (viewer.tier >= 0 && viewer.tier <= 4);

  const candidates: CrossWorkspaceCardLink[] = [
    {
      id: 'hop-programs',
      targetPage: 'programs',
      targetCardKey: 'funding',
      workspaceLabel: 'Programs',
      detail: 'Program funding & delivery',
    },
    {
      id: 'hop-grants',
      targetPage: 'grants',
      targetCardKey: 'awards',
      workspaceLabel: 'Grants',
      detail: 'Awards & obligations',
    },
    {
      id: 'hop-finances',
      targetPage: 'finances',
      targetCardKey: 'funds',
      workspaceLabel: 'Finances',
      detail: 'Restricted funds & spend',
    },
    ...(canSeeDonorDetail
      ? [
          {
            id: 'hop-donors',
            targetPage: 'donors' as const,
            targetCardKey: 'giving',
            workspaceLabel: 'Donors',
            detail: 'Designated giving YTD',
          },
        ]
      : []),
  ];

  return candidates.filter((item) => item.targetPage !== card.page);
}
