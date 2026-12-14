import React from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The realtime concurrency ceiling, as a test. Lib-owned half.
 *
 * This file plus its two siblings are the instrument:
 *   - here: the registry itself, `useWorkspaceBus`, and the public map channel
 *   - `src/features/team/hooks/teamRealtimeCensus.test.tsx`: team chat's three
 *   - `src/features/phil/hooks/philRealtimeCensus.test.tsx`: Phil's one
 *
 * Split that way because a feature's channels are the feature's business and
 * deep-importing its hooks from `src/lib` is a lint error, correctly. The
 * composite session table lives in `docs/engineering/REALTIME_POSTURE.md`, and
 * the three files are what keep it true.
 *
 * Before this existed, "how many Realtime channels does one workspace session
 * open?" was answerable only by reading twelve files and adding up, and nobody
 * trusted the sum. Two sites were in fact miscounted: `phil-job-*` looks like
 * two channels per Phil turn and has no production caller at all, and
 * `phil-assistant-runs-*` carried two `postgres_changes` bindings where one `*`
 * binding does the same work.
 *
 * The numbers here are a CEILING. Raising one is allowed; raising one without
 * re-deriving the concurrency limit in the posture doc is not. `postgres_changes`
 * costs one authorization check per BINDING per subscriber per matching change,
 * so bindings are what scale, not channels.
 */

const supabaseMocks = vi.hoisted(() => ({ removeChannel: vi.fn() }));

vi.mock('@lib/supabaseClient', async () => {
  const { makeFakeSupabaseModule } = await import('./realtimeTestKit');
  return makeFakeSupabaseModule(supabaseMocks.removeChannel);
});

import { realtimeCensus, resetRealtimeCensus } from './realtimeCensus';
import { useWorkspaceBus } from './useWorkspaceBus';
import { WORKSPACE_TABLES } from './workspaceTables';
import { useProgressiveNonprofits } from '@/hooks/useNonprofits';

const NONPROFIT_ID = 'np-census';

describe('realtime census', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    resetRealtimeCensus();
    supabaseMocks.removeChannel.mockClear();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    queryClient.clear();
    resetRealtimeCensus();
  });

  const mount = (ui: React.ReactElement) =>
    render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);

  describe('the workspace bus', () => {
    const Bus = () => {
      useWorkspaceBus(NONPROFIT_ID);
      return null;
    };

    it('is one channel carrying one binding per registry entry', () => {
      const view = mount(<Bus />);
      const census = realtimeCensus();

      expect(census.entries.map((e) => e.name)).toEqual([`workspace:${NONPROFIT_ID}`]);
      // 26 today. This is the number that multiplies by concurrent members of an
      // org, and adding a row to WORKSPACE_TABLES raises it, which is the point:
      // the registry is a two-line change and its cost should not be invisible.
      expect(census.postgresChanges).toBe(WORKSPACE_TABLES.length);
      expect(census.postgresChanges).toBeLessThanOrEqual(26);

      view.unmount();
      expect(realtimeCensus().channels).toBe(0);
    });

    it('opens nothing without a nonprofit', () => {
      const NoOrg = () => {
        useWorkspaceBus(null);
        return null;
      };
      const view = mount(<NoOrg />);
      expect(realtimeCensus().channels).toBe(0);
      view.unmount();
    });
  });

  describe('the public map', () => {
    // `DiscoveryMapShell` defaults `enableRealtime` to true, so this is what a
    // logged-out visitor to /map holds. `enabled: false` keeps the directory
    // query from firing; the realtime effect is gated only on the first flag.
    const MapVisitor = () => {
      useProgressiveNonprofits({ enableLiveRealtime: true, enabled: false });
      return null;
    };

    it('is one channel with five bindings and no filter on any of them', () => {
      const view = mount(<MapVisitor />);
      const census = realtimeCensus();

      expect(census.entries.map((e) => e.name)).toEqual(['nonprofits-realtime-map']);
      expect(census.postgresChanges).toBe(5);

      view.unmount();
      expect(realtimeCensus().channels).toBe(0);
    });
  });

  describe('the registry', () => {
    it('reports nothing left open after every consumer unmounts', () => {
      const Both = () => {
        useWorkspaceBus(NONPROFIT_ID);
        useProgressiveNonprofits({ enableLiveRealtime: true, enabled: false });
        return null;
      };
      const view = mount(<Both />);
      expect(realtimeCensus().channels).toBe(2);

      view.unmount();

      // A site that forgets to unsubscribe shows up here and nowhere else: the
      // app keeps working, the channel count climbs for the life of the tab, and
      // the first symptom is a long session degrading.
      expect(realtimeCensus().channels).toBe(0);
      expect(supabaseMocks.removeChannel).toHaveBeenCalledTimes(2);
    });
  });
});
