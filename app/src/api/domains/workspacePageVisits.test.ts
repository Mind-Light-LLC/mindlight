import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../client';
import { getCurrentUserId } from './entityCreation';
import { workspacePageVisitsApi } from './workspacePageVisits';
import type { WorkspaceCardTab } from './widgets/workspaceCardCatalog';

vi.mock('../client', () => ({ default: { rpc: vi.fn(), query: vi.fn() } }));
vi.mock('./entityCreation', () => ({ getCurrentUserId: vi.fn() }));

const rpc = vi.mocked(api.rpc);
const query = vi.mocked(api.query);
const userId = vi.mocked(getCurrentUserId);
const fails = (code: string) => ({ data: null, error: { code, message: 'from the database' } });

/** Runs the read's builder against a chain that records each call. */
function answerRead(rows: unknown, error: unknown = null) {
  const calls: Array<[string, unknown[]]> = [];
  const chain: Record<string, (...args: unknown[]) => unknown> = {};
  for (const name of ['select', 'eq', 'is', 'limit']) {
    chain[name] = (...args: unknown[]) => {
      calls.push([name, args]);
      return chain;
    };
  }
  query.mockImplementation(async (_table, builder) => {
    builder(chain);
    return error
      ? { data: [], error, count: 0, hasMore: false }
      : { data: rows, error: null, count: null, hasMore: false };
  });
  return calls;
}

describe('workspacePageVisitsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userId.mockResolvedValue('user-1');
  });

  describe('lastVisits', () => {
    it("reads only the signed-in person's live visits for one organization, bounded", async () => {
      const calls = answerRead([
        { page_key: 'home', last_visited_at: '2026-11-09T18:00:00+00:00' },
        { page_key: 'programs', last_visited_at: '2026-11-08T09:30:00+00:00' },
      ]);
      const result = await workspacePageVisitsApi.lastVisits('np-1');
      expect(query.mock.calls[0][0]).toBe('workspace_page_visits');
      expect(calls).toEqual([
        ['select', ['page_key, last_visited_at']],
        ['eq', ['nonprofit_id', 'np-1']],
        ['eq', ['user_id', 'user-1']],
        ['is', ['deleted_at', null]],
        ['limit', [50]],
      ]);
      expect(result).toEqual({
        data: [
          { pageKey: 'home', lastVisitedAt: '2026-11-09T18:00:00+00:00' },
          { pageKey: 'programs', lastVisitedAt: '2026-11-08T09:30:00+00:00' },
        ],
        error: null,
      });
    });

    it('leaves out a page this build does not know', async () => {
      answerRead([{ page_key: 'team', last_visited_at: '2026-11-09T18:00:00+00:00' }]);
      expect((await workspacePageVisitsApi.lastVisits('np-1')).data).toEqual([]);
    });

    it('says not available while the table does not exist', async () => {
      for (const code of ['PGRST205', '42P01']) {
        answerRead(null, { code, message: 'missing' });
        const result = await workspacePageVisitsApi.lastVisits('np-1');
        expect(result.data).toBeNull();
        expect(result.error).toEqual({
          code: 'not_available',
          message: 'Your last visits are not available yet.',
        });
      }
    });

    it('refuses a row without a readable time', async () => {
      answerRead([{ page_key: 'home', last_visited_at: 'yesterday' }]);
      expect((await workspacePageVisitsApi.lastVisits('np-1')).error?.code).toBe(
        'unexpected_shape',
      );
    });

    it('asks a signed-out person to sign in before reading anything', async () => {
      userId.mockResolvedValue(null);
      expect((await workspacePageVisitsApi.lastVisits('np-1')).error?.code).toBe('signed_out');
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('markVisited', () => {
    it('records the visit by the server clock and returns the one before it', async () => {
      rpc.mockResolvedValue({
        data: [
          {
            previous_visit_at: '2026-11-08T09:30:00+00:00',
            visited_at: '2026-11-10T08:00:00+00:00',
          },
        ],
        error: null,
      });
      const result = await workspacePageVisitsApi.markVisited('np-1', 'home');
      expect(rpc).toHaveBeenCalledWith('mark_workspace_page_visit', {
        p_nonprofit_id: 'np-1',
        p_page_key: 'home',
      });
      expect(result).toEqual({
        data: {
          pageKey: 'home',
          previousVisitAt: '2026-11-08T09:30:00+00:00',
          visitedAt: '2026-11-10T08:00:00+00:00',
        },
        error: null,
      });
    });

    it('returns no previous visit the first time', async () => {
      rpc.mockResolvedValue({
        data: [{ previous_visit_at: null, visited_at: '2026-11-10T08:00:00+00:00' }],
        error: null,
      });
      expect((await workspacePageVisitsApi.markVisited('np-1', 'grants')).data).toEqual({
        pageKey: 'grants',
        previousVisitAt: null,
        visitedAt: '2026-11-10T08:00:00+00:00',
      });
    });

    it('says not available while the function does not exist, and names other failures', async () => {
      const codes: Array<[string, string]> = [
        ['PGRST202', 'not_available'],
        ['42883', 'not_available'],
        ['42501', 'forbidden'],
        ['23514', 'database'],
      ];
      for (const [code, expected] of codes) {
        rpc.mockResolvedValue(fails(code));
        expect((await workspacePageVisitsApi.markVisited('np-1', 'home')).error?.code).toBe(
          expected,
        );
      }
    });

    it.each([
      ['no row', []],
      [
        'two rows',
        [{ visited_at: '2026-11-10T08:00:00Z' }, { visited_at: '2026-11-10T08:00:00Z' }],
      ],
      ['no visit time', [{ previous_visit_at: null, visited_at: null }]],
      [
        'an unreadable previous visit',
        [{ previous_visit_at: 7, visited_at: '2026-11-10T08:00:00Z' }],
      ],
    ])('refuses %s', async (_label, data) => {
      rpc.mockResolvedValue({ data, error: null });
      expect((await workspacePageVisitsApi.markVisited('np-1', 'home')).error?.code).toBe(
        'unexpected_shape',
      );
    });

    it('refuses a page outside the workspace, or no person, before writing anything', async () => {
      const notAPage = 'settings' as WorkspaceCardTab;
      expect((await workspacePageVisitsApi.markVisited('np-1', notAPage)).error?.code).toBe(
        'invalid_input',
      );
      expect((await workspacePageVisitsApi.markVisited('', 'home')).error?.code).toBe(
        'invalid_input',
      );
      userId.mockResolvedValue(null);
      expect((await workspacePageVisitsApi.markVisited('np-1', 'home')).error?.code).toBe(
        'signed_out',
      );
      expect(rpc).not.toHaveBeenCalled();
    });
  });
});
