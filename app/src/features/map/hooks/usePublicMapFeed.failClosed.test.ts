import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * FAIL CLOSED.
 *
 * `usePublicMapFeed` used to compute its projection as:
 *
 *   if (!FLAG || !Array.isArray(mapQuery.data) || mapQuery.data.length === 0) return null;
 *   const data = projection ?? progressive.data;
 *
 * so an errored OR merely empty v1 response silently put the legacy progressive
 * query back in front of the user. That query reads `nonprofits` directly and is the
 * broad one; the v1 feed exists to be narrow. Falling back on empty re-widens exactly
 * the surface this path closes, with no signal.
 *
 * These tests pin the corrected contract:
 *   - flag ON  -> the legacy query is not enabled at all, and an empty v1 result
 *                 stays empty rather than becoming the broad query's rows
 *   - flag ON  -> an error surfaces instead of being masked by cached rows
 *   - flag OFF -> the legacy path is untouched
 *
 * The flag is read at module scope, so each case re-imports the module under a
 * stubbed env.
 */

const progressiveCalls: Array<{ enabled?: boolean }> = [];

let mapQueryResult: { data?: unknown; isFetching: boolean; error: unknown } = {
  data: [],
  isFetching: false,
  error: null,
};

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => mapQueryResult,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock('@hooks/useNonprofits', () => ({
  QUERY_KEYS: { publicMapItems: ['publicMapItems'], nonprofits: ['nonprofits'] },
  useProgressiveNonprofits: (options: { enabled?: boolean } = {}) => {
    progressiveCalls.push(options);
    return {
      data: [{ id: 'legacy-row-that-must-not-leak' }],
      isFetching: false,
      isLoading: false,
      isComplete: true,
      error: null,
    };
  },
}));

vi.mock('@/api', () => ({ publicMapApi: { listItems: vi.fn() } }));
vi.mock('../utils/publicMapFeed', () => ({ mapPublicMapRowsToDiscovery: (r: unknown) => r }));
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return { ...actual, useEffect: () => undefined, useMemo: (fn: () => unknown) => fn() };
});

async function loadHook(flag: 'true' | 'false') {
  vi.resetModules();
  vi.stubEnv('VITE_PUBLIC_MAP_FEED_V1', flag);
  progressiveCalls.length = 0;
  return (await import('./usePublicMapFeed')).usePublicMapFeed;
}

beforeEach(() => {
  mapQueryResult = { data: [], isFetching: false, error: null };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('usePublicMapFeed fails closed', () => {
  it('does not run the legacy broad query at all when the v1 feed is on', async () => {
    const usePublicMapFeed = await loadHook('true');
    usePublicMapFeed();
    expect(progressiveCalls).toHaveLength(1);
    expect(progressiveCalls[0].enabled).toBe(false);
  });

  it('an empty v1 result stays empty instead of becoming the broad query rows', async () => {
    const usePublicMapFeed = await loadHook('true');
    mapQueryResult = { data: [], isFetching: false, error: null };
    const r = usePublicMapFeed();
    expect(r.usesPublicMapFeed).toBe(true);
    expect(r.data).toEqual([]);
  });

  it('a failed v1 query does not fall through to the broad query', async () => {
    const usePublicMapFeed = await loadHook('true');
    mapQueryResult = { data: undefined, isFetching: false, error: new Error('boom') };
    const r = usePublicMapFeed();
    expect(r.data).toEqual([]);
    expect(r.error).toBeInstanceOf(Error);
  });

  it('surfaces an error even when rows are present, rather than masking it', async () => {
    const usePublicMapFeed = await loadHook('true');
    mapQueryResult = { data: [{ id: 'a' }], isFetching: false, error: new Error('stale') };
    const r = usePublicMapFeed();
    expect(r.data).toHaveLength(1);
    expect(r.error).toBeInstanceOf(Error);
  });

  it('leaves the legacy path enabled and unchanged when the flag is off', async () => {
    const usePublicMapFeed = await loadHook('false');
    const r = usePublicMapFeed();
    expect(progressiveCalls[0].enabled).toBe(true);
    expect(r.usesPublicMapFeed).toBe(false);
    expect(r.data).toEqual([{ id: 'legacy-row-that-must-not-leak' }]);
  });
});
