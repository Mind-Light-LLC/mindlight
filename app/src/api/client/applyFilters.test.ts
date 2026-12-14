import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Regression coverage for `ApiClientBase._applyFilters`, the real `ApiClient.list`
 * filter path, and `eventsApi.listAuctionItems`.
 *
 * A bare `null` filter value ("this column IS NULL") was previously dropped
 * alongside `undefined`, causing `listAuctionItems` (`{ nonprofit_id, deleted_at: null }`)
 * to omit the `deleted_at IS NULL` constraint and surface soft-deleted items on reload.
 */

const ops = vi.hoisted(() => ({ value: [] as Array<[string, ...unknown[]]> }));
const response = vi.hoisted(() => ({
  value: { data: [] as unknown[], error: null as unknown, count: 0 as number },
}));

vi.mock('@lib/supabaseClient', () => {
  const query = {
    eq: (c: string, v: unknown) => {
      ops.value.push(['eq', c, v]);
      return query;
    },
    neq: (c: string, v: unknown) => {
      ops.value.push(['neq', c, v]);
      return query;
    },
    gt: (c: string, v: unknown) => {
      ops.value.push(['gt', c, v]);
      return query;
    },
    gte: (c: string, v: unknown) => {
      ops.value.push(['gte', c, v]);
      return query;
    },
    lt: (c: string, v: unknown) => {
      ops.value.push(['lt', c, v]);
      return query;
    },
    lte: (c: string, v: unknown) => {
      ops.value.push(['lte', c, v]);
      return query;
    },
    ilike: (c: string, v: string) => {
      ops.value.push(['ilike', c, v]);
      return query;
    },
    is: (c: string, v: unknown) => {
      ops.value.push(['is', c, v]);
      return query;
    },
    in: (c: string, v: readonly unknown[]) => {
      ops.value.push(['in', c, v]);
      return query;
    },
    order: (c: string, opts: unknown) => {
      ops.value.push(['order', c, opts]);
      return query;
    },
    limit: (n: number) => {
      ops.value.push(['limit', n]);
      return query;
    },
    range: (a: number, b: number) => {
      ops.value.push(['range', a, b]);
      return query;
    },
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(response.value).then(resolve, reject),
  };
  return {
    supabase: {
      from: (table: string) => {
        ops.value.push(['from', table]);
        return {
          select: (cols: string, countOpt: unknown) => {
            ops.value.push(['select', cols, countOpt]);
            return query;
          },
        };
      },
    },
  };
});

vi.mock('browser-image-compression', () => ({ default: () => Promise.resolve() }));

import { ApiClientBase } from './ApiClientBase';
import { api } from './ApiClient';
import { eventsApi } from '../domains/events';

type RecordedQuery = {
  eq: (column: string, value: unknown) => RecordedQuery;
  neq: (column: string, value: unknown) => RecordedQuery;
  gt: (column: string, value: unknown) => RecordedQuery;
  gte: (column: string, value: unknown) => RecordedQuery;
  lt: (column: string, value: unknown) => RecordedQuery;
  lte: (column: string, value: unknown) => RecordedQuery;
  ilike: (column: string, pattern: string) => RecordedQuery;
  in: (column: string, values: readonly unknown[]) => RecordedQuery;
  is: (column: string, value: unknown) => RecordedQuery;
};

function recordingQuery(): { q: RecordedQuery; calls: Array<[string, ...unknown[]]> } {
  const calls: Array<[string, ...unknown[]]> = [];
  const q: RecordedQuery = {
    eq: (k, v) => {
      calls.push(['eq', k, v]);
      return q;
    },
    neq: (k, v) => {
      calls.push(['neq', k, v]);
      return q;
    },
    gt: (k, v) => {
      calls.push(['gt', k, v]);
      return q;
    },
    gte: (k, v) => {
      calls.push(['gte', k, v]);
      return q;
    },
    lt: (k, v) => {
      calls.push(['lt', k, v]);
      return q;
    },
    lte: (k, v) => {
      calls.push(['lte', k, v]);
      return q;
    },
    ilike: (k, v) => {
      calls.push(['ilike', k, v]);
      return q;
    },
    in: (k, v) => {
      calls.push(['in', k, v]);
      return q;
    },
    is: (k, v) => {
      calls.push(['is', k, v]);
      return q;
    },
  };
  return { q, calls };
}

describe('ApiClientBase._applyFilters', () => {
  const base = new ApiClientBase();

  it('honors a bare null filter as an explicit IS NULL', () => {
    const { q, calls } = recordingQuery();
    base._applyFilters(q, { deleted_at: null });
    expect(calls).toEqual([['is', 'deleted_at', null]]);
  });

  it('still skips undefined filters so optional filters remain no-ops', () => {
    const { q, calls } = recordingQuery();
    base._applyFilters(q, { status: undefined, name: 'x' });
    expect(calls).toEqual([['eq', 'name', 'x']]);
  });

  it('supports operator objects including is:null, arrays, and comparisons', () => {
    const { q, calls } = recordingQuery();
    base._applyFilters(q, {
      deleted_at: { is: null },
      category: ['art', 'wine'],
      amount: { gte: 100, lt: 500 },
      title: { ilike: 'gala' },
    });
    expect(calls).toContainEqual(['is', 'deleted_at', null]);
    expect(calls).toContainEqual(['in', 'category', ['art', 'wine']]);
    expect(calls).toContainEqual(['gte', 'amount', 100]);
    expect(calls).toContainEqual(['lt', 'amount', 500]);
    expect(calls).toContainEqual(['ilike', 'title', '%gala%']);
  });
});

describe('ApiClient.list filter path (real list, mocked transport)', () => {
  beforeEach(() => {
    ops.value = [];
    response.value = { data: [], error: null, count: 0 };
  });

  it('sends IS NULL on the wire when a bare null filter is passed to api.list', async () => {
    await api.list(
      'event_auction_items',
      { nonprofit_id: 'np1', deleted_at: null },
      { orderBy: 'created_at' },
    );

    expect(ops.value).toContainEqual(['eq', 'nonprofit_id', 'np1']);
    expect(ops.value).toContainEqual(['is', 'deleted_at', null]);
  });

  it('excludes soft-deleted rows when eventsApi.listAuctionItems runs through real api.list', async () => {
    await eventsApi.listAuctionItems('np-auction-1');

    expect(ops.value).toContainEqual(['from', 'event_auction_items']);
    expect(ops.value).toContainEqual(['eq', 'nonprofit_id', 'np-auction-1']);
    expect(ops.value).toContainEqual(['is', 'deleted_at', null]);
  });

  it('skips undefined filters through the real list without regression', async () => {
    await api.list('event_auction_items', { status: undefined, title: 'lot-1' });

    expect(ops.value).toContainEqual(['eq', 'title', 'lot-1']);
    expect(ops.value.some(([, col]) => col === 'status')).toBe(false);
  });
});
