import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callsTo, cardRow as row, fake, filterValue, queue, resetFake } from './widgetTestClient';

vi.mock('../../client', async () => ({
  api: { supabase: (await import('./widgetTestClient')).fakeSupabase },
}));

import { LAYOUT_ROW_CAP, workspaceCardLayoutApi } from './workspaceCardLayoutApi';
import type { WorkspaceCardDraft } from './workspaceCardLayoutApi';

const SELECT = 'workspace_workflow_placements:select';
const INSERT = 'workspace_workflow_placements:insert';
const inserts = () => callsTo('workspace_workflow_placements', 'insert');
const removed = (key: string, overrides: Record<string, unknown> = {}) =>
  row(key, { id: `gone-${key}`, deleted_at: '2026-11-10T03:00:00Z', ...overrides });
const keys = (cards: { key: string }[] | undefined) => cards?.map((card) => card.key);
const code = async (pending: Promise<{ error: { code: string } | null }>) =>
  (await pending).error?.code;
const load = () => workspaceCardLayoutApi.load('org-a', 'financials', null);

beforeEach(resetFake);

describe('workspaceCardLayoutApi.load', () => {
  it('reports a page nobody has arranged, so it shows its default layout', async () => {
    expect((await load()).data).toEqual({
      arranged: false,
      placements: [],
      removed: [],
      removedCapped: false,
    });
    // Cards only a newer build knows are left out, so that page shows its default too.
    queue(SELECT, { data: [row('a-card-from-a-newer-build')], error: null });
    expect((await load()).data).toMatchObject({ arranged: false, placements: [] });
  });

  it('returns live cards in saved order with their sizes, and the cards someone removed', async () => {
    queue(SELECT, {
      data: [
        row('income', { position: 2 }),
        row('runway', { col_span: 4, row_span: 2 }),
        row('tax', { position: 5, pinned: true }),
        removed('funds', { id: 'gone-funds-earlier', deleted_at: '2026-11-09T03:00:00Z' }),
        removed('funds', { col_span: 2, row_span: 2 }),
        removed('income'), // removed once and put back, so it is live
        removed('a-card-from-a-newer-build'),
      ],
      error: null,
    });
    const layout = (await load()).data;
    expect(layout?.placements.map((card) => [card.key, card.colSpan, card.rowSpan])).toEqual([
      ['tax', null, null],
      ['runway', 4, 2],
      ['income', null, null],
    ]);
    // A removed card comes back as its latest row, so it can return at the size it had.
    expect(layout?.removed.map((card) => [card.id, card.colSpan, card.rowSpan])).toEqual([
      ['gone-funds', 2, 2],
    ]);
    expect(layout).toMatchObject({ arranged: true, removedCapped: false });
  });

  it('reads one page of one nonprofit, removed rows included, newest removals first', async () => {
    await workspaceCardLayoutApi.load('org-a', 'grants', 'page-1');
    const call = callsTo('workspace_workflow_placements', 'select')[0];
    expect(filterValue(call, 'eq', 'nonprofit_id')).toBe('org-a');
    expect(filterValue(call, 'eq', 'workspace_tab')).toBe('grants');
    expect(filterValue(call, 'eq', 'page_id')).toBe('page-1');
    // Removed rows are wanted, so nothing filters on deleted_at: it only orders.
    expect(call.filters.filter(([, column]) => column === 'deleted_at')).toEqual([
      ['order', 'deleted_at', { ascending: false, nullsFirst: true }],
    ]);
    expect(filterValue(call, 'limit', 'rows')).toBe(LAYOUT_ROW_CAP + 1);
  });

  it('says when a page holds more removed rows than one read returns', async () => {
    const history = Array.from({ length: LAYOUT_ROW_CAP }, (_, n) =>
      removed('funds', { id: `gone-${n}` }),
    );
    queue(
      SELECT,
      { data: history, error: null },
      { data: [row('runway'), ...history], error: null },
    );
    expect((await load()).data?.removedCapped).toBe(false);
    const capped = (await load()).data;
    expect(capped?.removedCapped).toBe(true);
    expect(keys(capped?.removed)).toEqual(['funds']);
  });

  it('reports a broken read instead of an empty page', async () => {
    queue(SELECT, { data: [row('runway', { nonprofit_id: 'org-b' })], error: null });
    expect(await code(load())).toBe('unexpected_shape');
    queue(SELECT, { data: [row('runway'), row('runway', { id: 'row-twin' })], error: null });
    expect(await code(load())).toBe('unexpected_shape');
    queue(SELECT, { data: null, error: { message: 'read denied', code: '42501' } });
    expect(await code(load())).toBe('forbidden');
  });

  it('refuses a bad scope and a signed-out reader before touching the DB', async () => {
    expect(await code(workspaceCardLayoutApi.load('', 'financials', null))).toBe('invalid_input');
    // Home has no saved pages.
    expect(await code(workspaceCardLayoutApi.load('org-a', 'home', 'page-1'))).toBe(
      'invalid_input',
    );
    fake.userId = null;
    expect(await code(workspaceCardLayoutApi.load('org-a', 'home', null))).toBe('signed_out');
    expect(fake.calls).toEqual([]);
  });
});

describe('workspaceCardLayoutApi.arrange', () => {
  const cards: WorkspaceCardDraft[] = [
    { key: 'runway', colSpan: 2, rowSpan: 2 },
    { key: 'waiting' },
    { key: 'income', colSpan: 2 },
  ];
  const saved = [
    row('runway', { col_span: 2, row_span: 2 }),
    row('waiting', { position: 1 }),
    row('income', { position: 2, col_span: 2 }),
  ];
  const arrange = (layout: WorkspaceCardDraft[] = cards) =>
    workspaceCardLayoutApi.arrange('org-a', 'financials', null, layout);
  const page = { nonprofit_id: 'org-a', workspace_tab: 'financials', page_id: null };
  const stored = (workflow_key: string, position: number, spans: (number | null)[]) => ({
    ...page,
    workflow_key,
    position,
    col_span: spans[0],
    row_span: spans[1],
    created_by: 'user-1',
  });

  it('writes one row per card, in order, on the first arrange', async () => {
    queue(INSERT, { data: [saved[2], saved[0], saved[1]], error: null });
    const result = await arrange();
    expect(inserts()).toHaveLength(1);
    expect(inserts()[0].rows).toEqual([
      stored('runway', 0, [2, 2]),
      stored('waiting', 1, [null, null]),
      stored('income', 2, [2, null]),
    ]);
    expect(filterValue(inserts()[0], 'limit', 'rows')).toBe(cards.length);
    expect(result.data).toMatchObject({ arranged: true, written: true, removed: [] });
    expect(keys(result.data?.placements)).toEqual(['runway', 'waiting', 'income']);
  });

  it('writes nothing when the page is already arranged, and returns what is saved', async () => {
    queue(SELECT, { data: [row('tax'), removed('runway')], error: null });
    const result = await arrange();
    expect(result.data).toMatchObject({ arranged: true, written: false });
    expect(keys(result.data?.placements)).toEqual(['tax']);
    expect(keys(result.data?.removed)).toEqual(['runway']);
    expect(inserts()).toHaveLength(0);
  });

  it('yields to a teammate who arranged the page in the same moment', async () => {
    queue(SELECT, { data: [], error: null }, { data: [row('tax')], error: null });
    queue(INSERT, { data: null, error: { message: 'duplicate key', code: '23505' } });
    const result = await arrange();
    expect(result.error).toBeNull();
    expect(result.data?.written).toBe(false);
    expect(keys(result.data?.placements)).toEqual(['tax']);
  });

  it('refuses a layout it cannot store before touching the DB', async () => {
    const bad: WorkspaceCardDraft[][] = [
      [],
      [{ key: 'runway' }, { key: 'not-a-card' }],
      [{ key: 'runway' }, { key: 'runway' }],
      [{ key: 'runway', colSpan: 5 }],
      [{ key: 'runway', rowSpan: 0 }],
      [{ key: 'deadlines' }], // a Grants card, not a Finances one
    ];
    for (const layout of bad) {
      expect(await code(arrange(layout)), JSON.stringify(layout)).toBe('invalid_input');
    }
    const onHomePage = workspaceCardLayoutApi.arrange('org-a', 'home', 'page-1', cards);
    expect(await code(onHomePage)).toBe('invalid_input');
    fake.userId = null;
    expect(await code(arrange())).toBe('signed_out');
    expect(fake.calls).toEqual([]);
  });

  it('saves Home with its borrowed cards', async () => {
    const home = { workspace_tab: 'home' };
    queue(INSERT, {
      data: [row('finances.runway', home), row('waiting', { ...home, position: 1 })],
      error: null,
    });
    const result = await workspaceCardLayoutApi.arrange('org-a', 'home', null, [
      { key: 'finances.runway' },
      { key: 'waiting' },
    ]);
    expect(keys(result.data?.placements)).toEqual(['finances.runway', 'waiting']);
    expect(inserts()[0].rows?.map((item) => item.page_id)).toEqual([null, null]);
  });

  it('reports a failed or partial write instead of a saved layout', async () => {
    queue(INSERT, { data: null, error: { message: 'insert denied', code: '42501' } });
    expect(await code(arrange())).toBe('forbidden');
    queue(INSERT, { data: [saved[0], saved[1]], error: null });
    expect(await code(arrange())).toBe('unexpected_shape');
    queue(SELECT, { data: null, error: { message: 'read failed' } });
    expect(await code(arrange())).toBe('database');
    // A conflict whose winner cannot be read back is an error, never an empty layout.
    queue(INSERT, { data: null, error: { message: 'duplicate key', code: '23505' } });
    expect(await code(arrange())).toBe('database');
  });
});
