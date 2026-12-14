/**
 * Widget drafts Phil has staged for this page and nobody has decided yet (thread 7, "lands
 * here"). While a `stage_widget_create` work item is `pending_approval` for this page's tab,
 * the grid shows a dashed ghost card at the size the real card will take, after the other
 * cards, which is where an approved card is placed. Approving or rejecting the draft moves
 * the row out of `pending_approval`, and the next read drops the ghost.
 *
 * Dark behind `phil.widget_create`: with the flag off nothing is read and the page's layout
 * and catalog pass through untouched. Only the person who asked for the draft sees its ghost
 * (open decision #11, default: `requested_by` is the viewer). Reads go through the existing
 * `agentTaskFeed` work-item read in `@api`; nothing is written.
 */
import { useEffect, useState } from 'react';
import { agentTaskFeed, type PhilWorkItemRow } from '@api';
import { getSessionUserAuth } from '@api/domains/auth';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { cardSize, defineCard } from './cardSizes';
import { parseOrgScopeKey } from './customViewLoader';
import type {
  CardCatalog,
  CardDefinition,
  CardLayout,
  CardPage,
  CardSize,
  LayoutItem,
} from './gridTypes';

export const WIDGET_CREATE_CAPABILITY = 'stage_widget_create';
/** `draft.` keys are stripped before a layout is saved, so a ghost is never persisted. */
export const PENDING_GHOST_KEY_PREFIX = 'draft.landing-';
/** How often the page re-reads its pending drafts while the flag is on. */
export const PENDING_DRAFT_POLL_MS = 20_000;

export interface PendingWidgetDraft {
  /** The work item's id. */
  readonly id: string;
  /** The key the ghost is laid out under on this page. */
  readonly key: string;
  readonly title: string;
  readonly card: CardDefinition;
}

const NONE: readonly PendingWidgetDraft[] = Object.freeze([]);
/** Mirrors `WIDE_MARKS` in `customViewAdapter.ts`: these view marks install as wide cards. */
const WIDE_MARKS = new Set(['gantt', 'sankey', 'table', 'bars']);
/** Mirrors `VIEW_FACE_MARKS` in the Edge `parseView.ts`. */
const FACE_MARKS: Readonly<Record<string, string>> = {
  goal: 'rings',
  chart: 'bars',
  figure: 'meters',
  table: 'table',
};
/** The widget `tab` each card page installs into. A page with no tab shows no ghost. */
const PAGE_TABS: Partial<Record<CardPage, string>> = {
  home: 'home',
  finances: 'financials',
  grants: 'grants',
  donors: 'donors',
  programs: 'programs',
  events: 'events',
  campaigns: 'campaigns',
  team: 'team',
  verification: 'verification',
};

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function pageWidgetTab(page: CardPage): string | null {
  return PAGE_TABS[page] ?? null;
}

export function pendingGhostKey(id: string): string {
  return `${PENDING_GHOST_KEY_PREFIX}${id
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 40)}`;
}

/**
 * The size the approved card comes in at: a wide view (by its span or its mark) is 2 by 2,
 * every other card 2 by 1, the default sizes `viewCardSizeSpec` gives installed cards.
 */
export function landingSize(args: Record<string, unknown>): CardSize {
  if (text(args.kind) && text(args.kind) !== 'view') return cardSize(2, 1);
  const descriptor = record(args.descriptor) ?? {};
  const mark = text(descriptor.mark) || FACE_MARKS[text(args.face)] || '';
  return text(descriptor.span) === 'wide' || WIDE_MARKS.has(mark) ? cardSize(2, 2) : cardSize(2, 1);
}

/** The staged widget args a work item carries (`draft_action.taskAction.args`). */
function stagedArgs(row: PhilWorkItemRow): Record<string, unknown> | null {
  const action = record(record(row.draft_action)?.taskAction);
  if (!action || text(action.target) !== WIDGET_CREATE_CAPABILITY) return null;
  return record(action.args);
}

/** The viewer's own undecided widget drafts for this page, oldest first. */
export function pendingWidgetDrafts(
  rows: readonly PhilWorkItemRow[],
  scope: { page: CardPage; pageId: string | null; userId: string },
): PendingWidgetDraft[] {
  const tab = pageWidgetTab(scope.page);
  if (!tab || !scope.userId) return [];
  const drafts: PendingWidgetDraft[] = [];
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const row of sorted) {
    if (row.status !== 'pending_approval' || row.capability_key !== WIDGET_CREATE_CAPABILITY)
      continue;
    if (row.requested_by !== scope.userId) continue;
    const args = stagedArgs(row);
    if (!args || text(args.tab) !== tab || (text(args.pageId) || null) !== scope.pageId) continue;
    const key = pendingGhostKey(row.id);
    const size = landingSize(args);
    const title = text(args.name) || row.title || 'New card';
    const card = defineCard({
      key,
      title,
      page: scope.page,
      group: 'programs',
      hasSummaryFace: true,
      size: { min: size, max: size, presets: [size], defaultSize: size },
    });
    drafts.push({ id: row.id, key, title, card });
  }
  return drafts;
}

/** The catalog and layout the grid draws: the page's own, with each ghost after the cards. */
export function withPendingGhosts(
  catalog: CardCatalog,
  layout: CardLayout,
  drafts: readonly PendingWidgetDraft[],
): { catalog: CardCatalog; layout: CardLayout } {
  if (drafts.length === 0) return { catalog, layout };
  const own = layout.filter((item) => !item.key.startsWith(PENDING_GHOST_KEY_PREFIX));
  const shown = own.filter((item) => !item.removed);
  const ghosts: LayoutItem[] = drafts.map((draft) => ({
    key: draft.key,
    order: 0,
    ...draft.card.defaultSize,
    removed: false,
  }));
  const ordered = [...shown, ...ghosts, ...own.filter((item) => item.removed)];
  const merged = new Map(catalog);
  for (const draft of drafts) merged.set(draft.key, draft.card);
  return { catalog: merged, layout: ordered.map((item, order) => ({ ...item, order })) };
}

const sizeOf = (draft: PendingWidgetDraft): string =>
  `${draft.key}|${draft.title}|${draft.card.defaultSize.colSpan}x${draft.card.defaultSize.rowSpan}`;
const sameDrafts = (a: readonly PendingWidgetDraft[], b: readonly PendingWidgetDraft[]) =>
  a.map(sizeOf).join(',') === b.map(sizeOf).join(',');

/** The signed-in person's profile id, or empty when there is none or the read fails. */
async function sessionUserId(): Promise<string> {
  try {
    const { data } = await getSessionUserAuth();
    return text(data?.user?.id);
  } catch {
    return '';
  }
}

/** The org's recent work items; a thrown read comes back as an error, never a rejection. */
async function listWorkItems(
  nonprofitId: string,
): Promise<{ data: readonly PhilWorkItemRow[]; error: unknown }> {
  try {
    return await agentTaskFeed.listAgentWorkItems(nonprofitId);
  } catch (error) {
    return { data: [], error };
  }
}

/** Reads this viewer's pending widget drafts for the page while `phil.widget_create` is on. */
export function usePendingWidgetDrafts(args: {
  readonly page: CardPage;
  readonly orgKey: string | null | undefined;
}): readonly PendingWidgetDraft[] {
  const { page, orgKey } = args;
  const scope = parseOrgScopeKey(orgKey ?? '');
  const nonprofitId = scope?.nonprofitId ?? '';
  const pageId = scope?.pageId ?? null;
  const flagOn = useOrgFeatureFlag('phil.widget_create', nonprofitId || null);
  const enabled = flagOn && Boolean(nonprofitId && pageWidgetTab(page));
  const scopeKey = `${nonprofitId}|${pageId ?? ''}|${page}`;
  const [state, setState] = useState<{ scopeKey: string; drafts: readonly PendingWidgetDraft[] }>({
    scopeKey: '',
    drafts: NONE,
  });

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    const read = async () => {
      // Signed out reads nothing: a ghost belongs to the person who asked for the draft.
      const userId = await sessionUserId();
      if (!live || !userId) return;
      const result = await listWorkItems(nonprofitId);
      // A failed read keeps what is on screen; the next read corrects it.
      if (!live || result.error) return;
      const next = pendingWidgetDrafts(result.data, { page, pageId, userId });
      setState((prev) =>
        prev.scopeKey === scopeKey && sameDrafts(prev.drafts, next)
          ? prev
          : { scopeKey, drafts: next.length ? next : NONE },
      );
    };
    const onFocus = () => void read();
    onFocus();
    const timer = window.setInterval(onFocus, PENDING_DRAFT_POLL_MS);
    window.addEventListener('focus', onFocus);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, nonprofitId, page, pageId, scopeKey]);

  return enabled && state.scopeKey === scopeKey ? state.drafts : NONE;
}
