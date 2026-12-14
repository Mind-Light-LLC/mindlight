import { describe, it, expect, vi, beforeEach } from 'vitest';
import originalApi from '@api/client';
const api = originalApi as any;
import {
  listNonprofits,
  hasCachedNonprofits,
  getCachedNonprofits,
  getNonprofitById,
  updateNonprofit,
  resolveNonprofitId,
  queryNonprofits,
  managePrograms,
} from './nonprofits';

// Mock dependecies
vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    update: vi.fn(),
    query: vi.fn(),
    list: vi.fn(),
    rpc: vi.fn(),
    invoke: vi.fn(),
    fetchResilient: vi.fn(),
    supabase: {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              limit: vi.fn(() => ({
                maybeSingle: vi.fn(),
              })),
            })),
          })),
        })),
      })),
    },
  },
}));

describe('nonprofitsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('listNonprofits', () => {
    it('calls api.fetchResilient without localStorage cache (discovery map is network-only)', async () => {
      api.fetchResilient.mockResolvedValue({ data: [], error: null });
      await listNonprofits();
      expect(api.fetchResilient).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ useCache: false }),
      );
    });

    it('throws error if fetchResilient returns error', async () => {
      api.fetchResilient.mockResolvedValue({ data: null, error: new Error('Failed') });
      await expect(listNonprofits()).rejects.toThrow('Failed');
    });
  });

  describe('cache helpers', () => {
    it('hasCachedNonprofits is always false (list not persisted)', () => {
      expect(hasCachedNonprofits()).toBe(false);
    });

    it('getCachedNonprofits is always empty (list not persisted)', () => {
      expect(getCachedNonprofits()).toEqual([]);
    });
  });

  describe('getNonprofitById', () => {
    it('calls api.get with nonprofits table', async () => {
      api.get.mockResolvedValue({ data: { id: '1' }, error: null });
      const result = await getNonprofitById('1');
      expect(api.get).toHaveBeenCalledWith('nonprofits', '1');
      expect(result).toEqual({ id: '1' });
    });
  });

  describe('updateNonprofit', () => {
    it('calls api.update with correct params', async () => {
      api.update.mockResolvedValue({ data: { id: '1' }, error: null });
      await updateNonprofit('1', { name: 'New' });
      expect(api.update).toHaveBeenCalledWith('nonprofits', '1', { name: 'New' });
    });
  });

  describe('resolveNonprofitId', () => {
    it('checks nonprofit_admins table first', async () => {
      const mockMaybeSingle = vi
        .fn()
        .mockResolvedValue({ data: { nonprofit_id: 'np-admin' }, error: null });
      const mockLimit = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
      const mockEq2 = vi.fn(() => ({ limit: mockLimit }));
      const mockEq1 = vi.fn(() => ({ eq: mockEq2 }));
      const mockSelect = vi.fn(() => ({ eq: mockEq1 }));
      const mockFrom = vi.fn(() => ({ select: mockSelect }));

      api.supabase.from = mockFrom;

      const result = await resolveNonprofitId('u-1');

      expect(mockFrom).toHaveBeenCalledWith('nonprofit_admins');
      expect(mockEq1).toHaveBeenCalledWith('user_id', 'u-1');
      expect(result).toBe('np-admin');
    });

    it('falls back to nonprofit_volunteers if admin check returns null', async () => {
      // First call returns null
      const mockMaybeSingleAdmin = vi.fn().mockResolvedValue({ data: null, error: null });
      // Second call returns data
      const mockMaybeSingleVol = vi
        .fn()
        .mockResolvedValue({ data: { nonprofit_id: 'np-vol' }, error: null });

      let callCount = 0;
      const mockFrom = vi.fn((_table) => {
        const maybeSingle = callCount === 0 ? mockMaybeSingleAdmin : mockMaybeSingleVol;
        callCount++;
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                limit: vi.fn(() => ({
                  maybeSingle,
                })),
              })),
            })),
          })),
        };
      });

      api.supabase.from = mockFrom;

      const result = await resolveNonprofitId('u-1');

      expect(result).toBe('np-vol');
      expect(mockFrom).toHaveBeenCalledWith('nonprofit_volunteers');
    });
  });

  describe('queryNonprofits', () => {
    it('calls api.query with nonprofits table', async () => {
      const builder = vi.fn();
      await queryNonprofits(builder);
      expect(api.query).toHaveBeenCalledWith('nonprofits', builder);
    });
  });

  describe('managePrograms', () => {
    it('calls api.invoke with nonprofit-api and correct action', async () => {
      await managePrograms({ foo: 'bar' });
      expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
        action: 'manage-programs',
        foo: 'bar',
      });
    });
  });
});
