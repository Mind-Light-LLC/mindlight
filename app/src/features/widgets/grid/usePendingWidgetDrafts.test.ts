import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilWorkItemRow } from '@api';
import { cardSize, defineCard } from './cardSizes';
import type { CardCatalog, CardLayout } from './gridTypes';

const listAgentWorkItems = vi.fn();
const flagState = { on: false };
const session = { user: { id: 'user-asker' } as { id: string } | null };

vi.mock('@api', () => ({
  agentTaskFeed: { listAgentWorkItems: (...args: unknown[]) => listAgentWorkItems(...args) },
}));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, nonprofitId: string | null) =>
    key === 'phil.widget_create' && Boolean(nonprofitId) && flagState.on,
}));
vi.mock('@api/domains/auth', () => ({
  getSessionUserAuth: async () => ({ data: { user: session.user }, error: null }),
}));

const {
  landingSize,
  pageWidgetTab,
  pendingGhostKey,
  pendingWidgetDrafts,
  usePendingWidgetDrafts,
  withPendingGhosts,
  PENDING_GHOST_KEY_PREFIX,
} = await import('./usePendingWidgetDrafts');

const ORG = '11111111-1111-4111-8111-111111111111';
const ITEM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function row(over: Partial<PhilWorkItemRow> & { args?: Record<string, unknown> }): PhilWorkItemRow {
  const { args, ...rest } = over;
  return {
    id: ITEM,
    nonprofit_id: ORG,
    capability_key: 'stage_widget_create',
    status: 'pending_approval',
    requested_by: 'user-asker',
    title: 'Stage widget',
    created_at: '2026-12-10T10:00:00Z',
    draft_action: {
      kind: 'phil_v3_staged_action',
      taskAction: {
        target: 'stage_widget_create',
        args: args ?? { name: 'Spring Gala RSVPs', kind: 'view', tab: 'events', pageId: null },
      },
    },
    ...rest,
  } as PhilWorkItemRow;
}

const scope = { page: 'events' as const, pageId: null, userId: 'user-asker' };

describe('pendingWidgetDrafts', () => {
  it('keeps the asker’s own undecided draft for this page tab', () => {
    const [draft, ...rest] = pendingWidgetDrafts([row({})], scope);
    expect(rest).toEqual([]);
    expect(draft?.title).toBe('Spring Gala RSVPs');
    expect(draft?.key).toBe(pendingGhostKey(ITEM));
    expect(draft?.key.startsWith(PENDING_GHOST_KEY_PREFIX)).toBe(true);
    expect(draft?.card.fixed).toBe(true);
    expect(draft?.card.defaultSize).toEqual(cardSize(2, 1));
  });

  it('drops decided drafts, other capabilities, other tabs, other pages and other people', () => {
    const rows = [
      row({ status: 'approved' }),
      row({ status: 'executed' }),
      row({ status: 'rejected' }),
      row({ capability_key: 'stage_workspace_create' }),
      row({ requested_by: 'someone-else' }),
      row({ requested_by: null }),
      row({ args: { name: 'Gifts', tab: 'donors' } }),
      row({ args: { name: 'On a page', tab: 'events', pageId: ORG } }),
      row({ draft_action: { taskAction: { target: 'stage_workspace_create', args: {} } } }),
      row({ draft_action: null }),
    ];
    expect(pendingWidgetDrafts(rows, scope)).toEqual([]);
  });

  it('matches a custom page by its page id and shows nothing on a page with no widget tab', () => {
    const onPage = row({ args: { name: 'X', tab: 'events', pageId: ORG } });
    expect(pendingWidgetDrafts([onPage], { ...scope, pageId: ORG })).toHaveLength(1);
    expect(pendingWidgetDrafts([row({})], { ...scope, page: 'team-chat' })).toEqual([]);
    expect(pendingWidgetDrafts([row({})], { ...scope, userId: '' })).toEqual([]);
  });

  it('orders drafts oldest first and falls back to the row title', () => {
    const later = row({ id: 'b-2', created_at: '2026-12-10T11:00:00Z', args: { tab: 'events' } });
    const first = row({ id: 'a-1', created_at: '2026-12-10T09:00:00Z' });
    const drafts = pendingWidgetDrafts([later, first], scope);
    expect(drafts.map((d) => d.id)).toEqual(['a-1', 'b-2']);
    expect(drafts[1]?.title).toBe('Stage widget');
  });
});

describe('landingSize', () => {
  it('sizes a wide view 2 by 2 and everything else 2 by 1', () => {
    expect(landingSize({ kind: 'view', descriptor: { span: 'wide' } })).toEqual(cardSize(2, 2));
    expect(landingSize({ kind: 'view', descriptor: { mark: 'table' } })).toEqual(cardSize(2, 2));
    expect(landingSize({ kind: 'view', face: 'chart' })).toEqual(cardSize(2, 2));
    expect(landingSize({ kind: 'view', face: 'goal' })).toEqual(cardSize(2, 1));
    expect(landingSize({})).toEqual(cardSize(2, 1));
    expect(landingSize({ kind: 'task', descriptor: { span: 'wide' } })).toEqual(cardSize(2, 1));
  });

  it('maps finances to the financials tab', () => {
    expect(pageWidgetTab('finances')).toBe('financials');
    expect(pageWidgetTab('cases')).toBeNull();
  });
});

describe('withPendingGhosts', () => {
  const runway = defineCard({
    key: 'runway',
    title: 'Cash',
    page: 'events',
    group: 'programs',
    size: 'fixed',
  });
  const catalog: CardCatalog = new Map([['runway', runway]]);
  const layout: CardLayout = [
    { key: 'runway', order: 0, colSpan: 1, rowSpan: 1, removed: false },
    { key: 'gone', order: 1, colSpan: 1, rowSpan: 1, removed: true },
  ];

  it('passes the page’s own catalog and layout through untouched with no drafts', () => {
    const out = withPendingGhosts(catalog, layout, []);
    expect(out.catalog).toBe(catalog);
    expect(out.layout).toBe(layout);
  });

  it('puts each ghost after the visible cards and before removed ones, at its landing size', () => {
    const drafts = pendingWidgetDrafts(
      [row({ args: { name: 'Wide', tab: 'events', descriptor: { span: 'wide' } } })],
      scope,
    );
    const out = withPendingGhosts(catalog, layout, drafts);
    expect(out.layout.map((i) => [i.key, i.order, i.colSpan, i.rowSpan, i.removed])).toEqual([
      ['runway', 0, 1, 1, false],
      [pendingGhostKey(ITEM), 1, 2, 2, false],
      ['gone', 2, 1, 1, true],
    ]);
    expect(out.catalog.get(pendingGhostKey(ITEM))?.title).toBe('Wide');
    expect(catalog.has(pendingGhostKey(ITEM))).toBe(false);
  });
});

describe('usePendingWidgetDrafts', () => {
  beforeEach(() => {
    listAgentWorkItems.mockReset();
    listAgentWorkItems.mockResolvedValue({ data: [row({})], error: null });
    flagState.on = false;
    session.user = { id: 'user-asker' };
  });
  afterEach(() => vi.useRealTimers());

  it('reads nothing and returns no drafts while the flag is off', async () => {
    const { result } = renderHook(() => usePendingWidgetDrafts({ page: 'events', orgKey: ORG }));
    await Promise.resolve();
    expect(result.current).toEqual([]);
    expect(listAgentWorkItems).not.toHaveBeenCalled();
  });

  it('reads nothing without a signed-in viewer or a real organization', async () => {
    flagState.on = true;
    session.user = null;
    renderHook(() => usePendingWidgetDrafts({ page: 'events', orgKey: ORG }));
    renderHook(() => usePendingWidgetDrafts({ page: 'events', orgKey: 'org-a' }));
    await Promise.resolve();
    expect(listAgentWorkItems).not.toHaveBeenCalled();
  });

  it('returns the asker’s pending draft with the flag on, and drops it once decided', async () => {
    flagState.on = true;
    const { result } = renderHook(() => usePendingWidgetDrafts({ page: 'events', orgKey: ORG }));
    await waitFor(() => expect(result.current).toHaveLength(1));
    expect(listAgentWorkItems).toHaveBeenCalledWith(ORG);

    listAgentWorkItems.mockResolvedValue({ data: [row({ status: 'executed' })], error: null });
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(result.current).toEqual([]));
  });

  it('keeps what it showed when a read fails', async () => {
    flagState.on = true;
    const { result } = renderHook(() => usePendingWidgetDrafts({ page: 'events', orgKey: ORG }));
    await waitFor(() => expect(result.current).toHaveLength(1));
    const first = result.current;
    listAgentWorkItems.mockResolvedValue({ data: [], error: new Error('offline') });
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(listAgentWorkItems).toHaveBeenCalledTimes(2));
    expect(result.current).toBe(first);
  });
});
