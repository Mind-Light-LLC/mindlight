import { WORKSPACE_PAGE_TABS } from './widgetTypes';

/**
 * The closed list of cards each page of the workspace can hold.
 *
 * The database kept this list until 20261110023427_workspace_card_layout dropped
 * workspace_workflow_placements_known_key_check. It now checks only the key
 * pattern, so adding a card is a change to this file and needs no migration.
 * Source: .claude/plans/workspace-card-grid/pages.md.
 *
 * A bare key is a card of its own page. `<page>.<key>` is a card borrowed from
 * another page, for example `finances.runway` on Home.
 */

/** Home holds cards but has no saved pages, so it is a card tab and not a page tab. */
export const WORKSPACE_CARD_TABS = ['home', ...WORKSPACE_PAGE_TABS] as const;
export type WorkspaceCardTab = (typeof WORKSPACE_CARD_TABS)[number];

/**
 * Per page: the cards it shows by default, then the ones in its gallery, then
 * any still waiting for data. Programs ends with the campaign workflows the
 * first catalog carried, which no page lists yet.
 */
// prettier-ignore
export const WORKSPACE_CARD_KEYS = {
  home: [
    'waiting', 'finances.runway', 'grants.deadlines', 'donors.today', 'programs.enrolled',
    'since', 'week', 'phil',
  ],
  programs: [
    'enrolled', 'directory', 'funding', 'finances.budgets', 'waitlist', 'openings', 'intake', 'reports',
    'templates', 'people', 'stories', 'portfolio', 'grants.matches',
    'finances.runway', 'grants.deadlines', 'donors.today',
    'attendance',
    'campaigns', 'campaigns.case-builder', 'campaigns.quiet-phase', 'campaigns.timeline',
    // Workspace Genesis example boards (Housing, Pantry, Gala, Tutoring, LIHEAP).
    'households-searching', 'placements-vs-contract', 'unit-inspections', 'landlords-to-call',
    'grants-paying-for-placements',
    'households-this-week', 'running-low', 'saturday-volunteer-shifts', 'pounds-vs-food-bank-target',
    'mobile-pantry-stops',
    'raise-goal', 'seats-sold', 'sponsor-pledges', 'ticket-check-in', 'run-of-show', 'auction-items',
    'waiting', 'reading-growth', 'tutor-hours', 'sessions', 'consent',
    'applications-by-stage', 'verifications-expiring', 'assistance-paid-vs-allocation',
    'payment-proof', 'weatherization-referrals',
  ],
  grants: [
    'deadlines', 'draft', 'approvals', 'matches', 'applications', 'awards', 'library',
    'playbooks', 'reports', 'audit', 'declines', 'finances.funds',
  ],
  donors: [
    'today', 'giving', 'retention', 'lapsed', 'outreach', 'gift-sizes', 'thanks', 'commitments',
    'directory', 'segments', 'new-donors', 'statements', 'automations', 'reports', 'finances.income',
  ],
  financials: [
    'runway', 'waiting', 'up-next', 'income', 'money-flow', 'funds', 'budgets', 'spending',
    'bills', 'board-packet', 'tax',
    'payroll', 'requests', 'spend-down', 'payouts', 'statements', 'donor-giving', 'audit', 'pledges', 'overview',
    'year', 'cost',
  ],
} as const satisfies Record<WorkspaceCardTab, readonly string[]>;

export type StaticWorkspaceCardKey = (typeof WORKSPACE_CARD_KEYS)[WorkspaceCardTab][number];
export type DynamicViewCardKey = `view.${string}`;
export type DynamicTaskCardKey = `task.${string}`;
export type WorkspaceCardKey = StaticWorkspaceCardKey | DynamicViewCardKey | DynamicTaskCardKey;

export const VIEW_CARD_KEY_PATTERN =
  /^view\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const TASK_CARD_KEY_PATTERN =
  /^task\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isViewCardKey(value: unknown): value is DynamicViewCardKey {
  return typeof value === 'string' && VIEW_CARD_KEY_PATTERN.test(value);
}

export function toViewCardKey(installId: string): DynamicViewCardKey {
  const normalized = installId.trim().toLowerCase();
  const key = `view.${normalized}` as DynamicViewCardKey;
  if (!VIEW_CARD_KEY_PATTERN.test(key)) {
    throw new Error(`Invalid view card install id: ${installId}`);
  }
  return key;
}

export function isTaskCardKey(value: unknown): value is DynamicTaskCardKey {
  return typeof value === 'string' && TASK_CARD_KEY_PATTERN.test(value);
}

export function toTaskCardKey(installId: string): DynamicTaskCardKey {
  const normalized = installId.trim().toLowerCase();
  const key = `task.${normalized}` as DynamicTaskCardKey;
  if (!TASK_CARD_KEY_PATTERN.test(key)) {
    throw new Error(`Invalid task card install id: ${installId}`);
  }
  return key;
}

export function isWorkspaceCardTab(value: unknown): value is WorkspaceCardTab {
  return typeof value === 'string' && (WORKSPACE_CARD_TABS as readonly string[]).includes(value);
}

/** True when `value` is a card this page can hold (built-in catalog or installed `view.<uuid>` / `task.<uuid>`). */
export function isWorkspaceCardKey(
  tab: WorkspaceCardTab,
  value: unknown,
): value is WorkspaceCardKey {
  return (
    typeof value === 'string' &&
    ((WORKSPACE_CARD_KEYS[tab] as readonly string[]).includes(value) ||
      isViewCardKey(value) ||
      isTaskCardKey(value))
  );
}

/** The word a borrowed key starts with, for each page a card can be borrowed from. */
const BORROWED_FROM: ReadonlyMap<string, WorkspaceCardTab> = new Map([
  ['finances', 'financials'],
  ['grants', 'grants'],
  ['donors', 'donors'],
  ['programs', 'programs'],
]);

export interface WorkspaceCardSource {
  /** The page the card belongs to. It carries that page's colour wherever it is placed. */
  tab: WorkspaceCardTab;
  /** The card's key on the page it belongs to. */
  key: string;
  borrowed: boolean;
}

/**
 * Where a card comes from: `finances.runway` on Home is `runway` from Finances.
 * A dotted key whose first word is not another page, such as
 * `campaigns.timeline`, is a card of the page it sits on.
 */
export function workspaceCardSource(
  tab: WorkspaceCardTab,
  key: WorkspaceCardKey,
): WorkspaceCardSource {
  const dot = key.indexOf('.');
  const from = dot > 0 ? BORROWED_FROM.get(key.slice(0, dot)) : undefined;
  return from && from !== tab
    ? { tab: from, key: key.slice(dot + 1), borrowed: true }
    : { tab, key, borrowed: false };
}
