/**
 * The Phil page's secondary pills and their addresses. The page lives at
 * `phil:overview`; a pill other than the first adds one segment, so
 * `phil:overview:activity` opens Activity. That keeps every existing link to
 * `phil:overview` landing where it always did (Active now), and the shell, which
 * keys the body by its root (`phil`), never remounts the page on a pill click.
 */
import { PHIL_OVERVIEW_TAB_ID } from './philPageModel';

export const PHIL_PAGE_TABS = [
  { id: 'now', label: 'Active now' },
  { id: 'access', label: 'Access' },
  { id: 'activity', label: 'Activity' },
  { id: 'guardrails', label: 'Guardrails' },
] as const;

export type PhilPageTabId = (typeof PHIL_PAGE_TABS)[number]['id'];

export const DEFAULT_PHIL_PAGE_TAB: PhilPageTabId = 'now';

const PREFIX = `${PHIL_OVERVIEW_TAB_ID}:`;

const isPhilPageTab = (value: string): value is PhilPageTabId =>
  PHIL_PAGE_TABS.some((tab) => tab.id === value);

/**
 * The pill a dashboard address names, or null when the address is not the Phil
 * page. `phil:overview` and an unknown pill under it both open the first pill.
 */
export function parsePhilPageTab(address: unknown): PhilPageTabId | null {
  if (typeof address !== 'string') return null;
  const trimmed = address.trim();
  if (trimmed === PHIL_OVERVIEW_TAB_ID) return DEFAULT_PHIL_PAGE_TAB;
  if (!trimmed.startsWith(PREFIX)) return null;
  const pill = (trimmed.slice(PREFIX.length).split(':')[0] ?? '').trim();
  return isPhilPageTab(pill) ? pill : DEFAULT_PHIL_PAGE_TAB;
}

/** The dashboard address for a pill. The first pill keeps the bare page address. */
export const philPageTabAddress = (tab: PhilPageTabId): string =>
  tab === DEFAULT_PHIL_PAGE_TAB ? PHIL_OVERVIEW_TAB_ID : `${PREFIX}${tab}`;

const KEY_MOVES: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/** The pill an arrow, Home or End key moves to, or null for any other key. */
export function nextPhilPageTab(current: PhilPageTabId, key: string): PhilPageTabId | null {
  const move = KEY_MOVES[key];
  if (!move) return null;
  const index = PHIL_PAGE_TABS.findIndex((tab) => tab.id === current);
  return PHIL_PAGE_TABS[move(Math.max(index, 0), PHIL_PAGE_TABS.length)]?.id ?? null;
}
