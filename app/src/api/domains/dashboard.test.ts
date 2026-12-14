import { describe, it, expect, vi, beforeEach } from 'vitest';
import dashboardApi from './dashboard';

// Mock dependencies with a chained proxy to handle arbitrary Supabase call depths
const _createMockQuery = () => {
  const chain = {};
  const fn = vi.fn(() => chain);
  Object.assign(chain, {
    select: fn,
    eq: fn,
    in: fn,
    order: fn,
    limit: fn,
    single: fn,
    maybeSingle: fn,
    range: fn,
  });
  return fn;
};

vi.mock('@api/client', () => {
  const chain = {};
  const fn = vi.fn(() => chain);
  Object.assign(chain, {
    select: fn,
    eq: fn,
    in: fn,
    order: fn,
    limit: fn,
    single: fn,
    maybeSingle: fn,
    range: fn,
  });

  return {
    default: {
      batch: vi.fn(),
      supabase: {
        from: vi.fn(() => chain),
      },
    },
  };
});

vi.mock('./toolkit', () => ({
  toolkitApi: {
    fetchAll: vi.fn().mockResolvedValue({ items: [] }),
  },
}));

vi.mock('./nonprofits', () => ({
  resolveNonprofitId: vi.fn(),
  getNonprofit: vi.fn(),
  updateNonprofit: vi.fn(),
  queryNonprofits: vi.fn(),
  queryTeam: vi.fn(),
}));

import originalApi from '@api/client';
const api = originalApi as any;
import { toolkitApi } from './toolkit';

describe('dashboardApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Orchestration', () => {
    it('fetchAllModuleData batches initial queries then sub-queries for events', async () => {
      // Mock initial batch
      api.batch.mockResolvedValueOnce([
        { data: [{ id: 'evt-1' }], error: null }, // events
        { data: [], error: null }, // team
        { data: [], error: null }, // invites
        { data: [], error: null }, // donations
        { data: [], error: null }, // volunteers
        { data: [], error: null }, // team peer links
      ]);

      // Mock subsequent event-related batch
      api.batch.mockResolvedValueOnce([
        { data: [{ id: 'tk-1' }], error: null }, // tickets
        { data: [{ id: 'rsvp-1' }], error: null }, // rsvps
      ]);

      const result = await dashboardApi.fetchAllModuleData('np-1');

      expect(api.batch).toHaveBeenCalledTimes(2);
      expect(toolkitApi.fetchAll).toHaveBeenCalledWith('np-1');
      expect(result.events).toHaveLength(1);
      expect(result.tickets).toHaveLength(1);
      expect(result.rsvps).toHaveLength(1);
    });
  });

  describe('Delegates', () => {
    it('correctly re-exports domain methods', () => {
      expect(dashboardApi.getNonprofit).toBeDefined();
      expect(dashboardApi.updateNonprofit).toBeDefined();
    });
  });
});
