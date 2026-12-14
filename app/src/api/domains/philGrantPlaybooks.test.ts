import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * philGrantPlaybooks reads the `phil_grant_playbooks` table under the user session
 * (RLS, authenticated read). These tests assert the two read accessors: the active
 * read (hit / empty / signed-out / error) and the version list (ordered rows / empty
 * / error), against a mocked `../client`. There is no write path to test (read-only).
 */

const state: {
  userId: string | null;
  single: unknown;
  rows: unknown;
  error: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string | boolean]>;
  orderCalls: Array<[string, boolean]>;
} = {
  userId: 'me',
  single: null,
  rows: [],
  error: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
};

vi.mock('../client', () => {
  // `builder` is thenable so an awaited `.order()` chain (single or stacked)
  // resolves to the rows result, while `.order()` still returns the builder so
  // callers can stack a second order before awaiting.
  const builder = {
    select: () => builder,
    eq: (column: string, value: string | boolean) => {
      state.eqCalls.push([column, value]);
      return builder;
    },
    order: (column: string, options: { ascending: boolean }) => {
      state.orderCalls.push([column, options.ascending]);
      return builder;
    },
    maybeSingle: () => Promise.resolve({ data: state.single, error: state.error }),
    then: (resolve: (value: { data: unknown; error: { message: string } | null }) => unknown) =>
      resolve({ data: state.rows, error: state.error }),
  };
  return {
    api: {
      supabase: {
        auth: {
          getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }),
        },
        from: (table: string) => {
          state.table = table;
          return builder;
        },
      },
    },
  };
});

import {
  getActiveGrantPlaybook,
  listActiveGrantPlaybooks,
  listGrantPlaybookVersions,
} from './philGrantPlaybooks';

const SAMPLE_ROW = {
  id: 'pb-1',
  slug: 'grant-writing',
  version: 3,
  title: 'Grant writing skill',
  body: 'Lead with the need. Quantify outcomes. Mirror the funder language.',
  is_active: true,
  created_by: null,
  created_at: '2026-06-25T00:00:00.000Z',
  updated_at: '2026-06-25T00:00:00.000Z',
};

beforeEach(() => {
  state.userId = 'me';
  state.single = null;
  state.rows = [];
  state.error = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
});

describe('getActiveGrantPlaybook', () => {
  it('returns the active row on a hit, filtering by slug + is_active', async () => {
    state.single = SAMPLE_ROW;
    const row = await getActiveGrantPlaybook('grant-writing');
    expect(row).toEqual(SAMPLE_ROW);
    expect(state.table).toBe('phil_grant_playbooks');
    expect(state.eqCalls).toEqual([
      ['slug', 'grant-writing'],
      ['is_active', true],
    ]);
  });

  it('returns null when no active row exists', async () => {
    state.single = null;
    const row = await getActiveGrantPlaybook('grant-writing');
    expect(row).toBeNull();
  });

  it('returns null on a read error (no throw)', async () => {
    state.error = { message: 'boom' };
    const row = await getActiveGrantPlaybook('grant-writing');
    expect(row).toBeNull();
  });

  it('short-circuits to null when signed out (no query)', async () => {
    state.userId = null;
    const row = await getActiveGrantPlaybook('grant-writing');
    expect(row).toBeNull();
    expect(state.table).toBeNull();
  });

  it('short-circuits to null when no slug is given', async () => {
    const row = await getActiveGrantPlaybook('');
    expect(row).toBeNull();
    expect(state.table).toBeNull();
  });
});

describe('listGrantPlaybookVersions', () => {
  it('returns the rows ordered by version desc', async () => {
    const older = { ...SAMPLE_ROW, id: 'pb-0', version: 2, is_active: false };
    state.rows = [SAMPLE_ROW, older];
    const rows = await listGrantPlaybookVersions('grant-writing');
    expect(rows).toEqual([SAMPLE_ROW, older]);
    expect(state.eqCalls).toEqual([['slug', 'grant-writing']]);
    expect(state.orderCalls).toEqual([['version', false]]);
  });

  it('returns [] when there are no versions', async () => {
    state.rows = [];
    const rows = await listGrantPlaybookVersions('grant-writing');
    expect(rows).toEqual([]);
  });

  it('returns [] on a read error (no throw)', async () => {
    state.error = { message: 'boom' };
    const rows = await listGrantPlaybookVersions('grant-writing');
    expect(rows).toEqual([]);
  });

  it('returns [] when signed out (no query)', async () => {
    state.userId = null;
    const rows = await listGrantPlaybookVersions('grant-writing');
    expect(rows).toEqual([]);
    expect(state.table).toBeNull();
  });
});

describe('listActiveGrantPlaybooks', () => {
  it('returns the active rows filtered by is_active and ordered newest then title', async () => {
    const other = {
      ...SAMPLE_ROW,
      id: 'pb-2',
      slug: 'budget-narrative',
      title: 'Budget narrative',
    };
    state.rows = [SAMPLE_ROW, other];
    const rows = await listActiveGrantPlaybooks();
    expect(rows).toEqual([SAMPLE_ROW, other]);
    expect(state.table).toBe('phil_grant_playbooks');
    expect(state.eqCalls).toEqual([['is_active', true]]);
    expect(state.orderCalls).toEqual([
      ['updated_at', false],
      ['title', true],
    ]);
  });

  it('returns [] when there are no active playbooks', async () => {
    state.rows = [];
    const rows = await listActiveGrantPlaybooks();
    expect(rows).toEqual([]);
  });

  it('returns [] on a read error (no throw)', async () => {
    state.error = { message: 'boom' };
    const rows = await listActiveGrantPlaybooks();
    expect(rows).toEqual([]);
  });

  it('short-circuits to [] when signed out (no query)', async () => {
    state.userId = null;
    const rows = await listActiveGrantPlaybooks();
    expect(rows).toEqual([]);
    expect(state.table).toBeNull();
  });
});
